/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#include "mozilla/SadimShield.h"

#include "mozilla/BasePrincipal.h"
#include "mozilla/ClearOnShutdown.h"
#include "mozilla/Components.h"
#include "mozilla/ErrorResult.h"
#include "mozilla/Services.h"
#include "mozilla/StaticMutex.h"
#include "mozilla/StaticPtr.h"
#include "mozilla/content_classifier_ffi.h"
#include "mozilla/dom/Promise.h"
#include "mozilla/net/ChannelClassifierUtils.h"
#include "mozilla/net/UrlClassifierCommon.h"
#include "mozilla/sadim_shield_ffi.h"
#include "mozIThirdPartyUtil.h"
#include "nsIChannel.h"
#include "nsIHttpChannel.h"
#include "nsIHttpChannelInternal.h"
#include "nsILoadInfo.h"
#include "nsIObserverService.h"
#include "nsIPermissionManager.h"
#include "nsIURI.h"
#include "nsIWebProgressListener.h"
#include "nsNetUtil.h"
#include "nsProxyRelease.h"
#include "nsThreadUtils.h"
#include "xpcpublic.h"

namespace mozilla {

static StaticMutex sLock MOZ_UNANNOTATED;
static StaticRefPtr<SadimShieldEngine> sCurrent;
static StaticRefPtr<SadimShieldService> sInstance;
static Atomic<bool> sEnabled(false);

// The permission the site panel sets: DENY_ACTION turns SShield off for a
// site (docs/SHIELD.md section 7).
static constexpr nsLiteralCString kSitePermission = "sadim-shield"_ns;
// The permission Firefox's warning page sets when the user chooses "Continue
// anyway" (BlockedSiteParent.sys.mjs, ignoreWarningLink): ALLOW_ACTION for the
// session, for that site. SShield honours it for every later page load there.
static constexpr nsLiteralCString kContinuePermission = "safe-browsing"_ns;
static constexpr char kActedTopic[] = "sadim-shield-acted";

// SadimShieldEngine

NS_IMPL_ISUPPORTS(SadimShieldEngine, nsISadimShieldEngine)

SadimShieldEngine::SadimShieldEngine(SadimShieldFFIEngine* aEngine)
    : mLock("SadimShieldEngine::mLock"), mEngine(aEngine) {}

SadimShieldEngine::~SadimShieldEngine() {
  if (mEngine) {
    sadim_shield_destroy(mEngine);
    mEngine = nullptr;
  }
}

void SadimShieldEngine::Check(const SadimShieldRequest& aRequest,
                              SadimShieldResult& aResult) {
  MutexAutoLock lock(mLock);
  uint32_t flags = 0;
  nsresult rv = sadim_shield_check(
      mEngine, &aRequest.mUrl, &aRequest.mHost, &aRequest.mSourceHost,
      &aRequest.mType, aRequest.mThirdParty, &flags, &aResult.mRedirect,
      &aResult.mRewritten, &aResult.mNote);
  aResult.mFlags = NS_SUCCEEDED(rv) ? flags : 0;
  aResult.mTopLevel = aRequest.mTopLevel;
}

NS_IMETHODIMP
SadimShieldEngine::CheckUrl(const nsACString& aUrl,
                            const nsACString& aSourceUrl,
                            const nsACString& aType, nsACString& aResult) {
  MutexAutoLock lock(mLock);
  return sadim_shield_check_url(mEngine, &aUrl, &aSourceUrl, &aType,
                                &aResult);
}

NS_IMETHODIMP
SadimShieldEngine::Cosmetic(const nsACString& aUrl, nsACString& aResult) {
  MutexAutoLock lock(mLock);
  return sadim_shield_cosmetic(mEngine, &aUrl, &aResult);
}

NS_IMETHODIMP
SadimShieldEngine::GenericSelectors(const nsTArray<nsCString>& aClasses,
                                    const nsTArray<nsCString>& aIds,
                                    const nsTArray<nsCString>& aExceptions,
                                    nsTArray<nsCString>& aResult) {
  MutexAutoLock lock(mLock);
  return sadim_shield_generic_selectors(mEngine, &aClasses, &aIds,
                                        &aExceptions, &aResult);
}

NS_IMETHODIMP
SadimShieldEngine::GetStats(nsACString& aResult) {
  MutexAutoLock lock(mLock);
  return sadim_shield_stats(mEngine, &aResult);
}

// SadimShieldService

NS_IMPL_ISUPPORTS(SadimShieldService, nsISadimShield)

SadimShieldService::SadimShieldService() {
  // adblock-rust parses addresses with the domain resolver Firefox's content
  // classifier registers: Gecko's public suffix list (nsIEffectiveTLDService).
  // The crate is shared, so one resolver serves both; registering twice is a
  // no-op.
  (void)content_classifier_initialize_domain_resolver();
}

/* static */
already_AddRefed<SadimShieldService> SadimShieldService::GetSingleton() {
  MOZ_ASSERT(NS_IsMainThread());
  if (!sInstance) {
    sInstance = new SadimShieldService();
    ClearOnShutdown(&sInstance);
    RunOnShutdown([] {
      sEnabled = false;
      StaticMutexAutoLock lock(sLock);
      sCurrent = nullptr;
    });
  }
  return do_AddRef(sInstance);
}

NS_IMETHODIMP
SadimShieldService::Compile(const nsTArray<nsCString>& aIds,
                            const nsTArray<nsCString>& aCategories,
                            const nsTArray<nsCString>& aTexts,
                            const nsTArray<bool>& aTrusted,
                            const nsACString& aEmergency,
                            const nsACString& aResources, bool aDebug,
                            JSContext* aCx, dom::Promise** aResult) {
  MOZ_ASSERT(NS_IsMainThread());
  nsIGlobalObject* global = xpc::CurrentNativeGlobal(aCx);
  if (NS_WARN_IF(!global)) {
    return NS_ERROR_UNEXPECTED;
  }
  ErrorResult erv;
  RefPtr<dom::Promise> promise = dom::Promise::Create(global, erv);
  if (NS_WARN_IF(erv.Failed())) {
    return erv.StealNSResult();
  }
  nsMainThreadPtrHandle<dom::Promise> holder(
      new nsMainThreadPtrHolder<dom::Promise>("SadimShieldService::Compile",
                                              promise));

  // The texts share their buffers with the caller's strings; nothing is
  // copied until the compiler reads them.
  nsCOMPtr<nsIRunnable> task = NS_NewRunnableFunction(
      "SadimShieldService::Compile",
      [holder, ids = aIds.Clone(), categories = aCategories.Clone(),
       texts = aTexts.Clone(), trusted = aTrusted.Clone(),
       emergency = nsCString(aEmergency), resources = nsCString(aResources),
       aDebug]() mutable {
        SadimShieldFFIEngine* raw = nullptr;
        nsCString error;
        nsresult rv =
            sadim_shield_build(&ids, &categories, &texts, &trusted, &emergency,
                               &resources, aDebug, &raw, &error);
        // Free the list texts here, off the main thread.
        texts.Clear();
        NS_DispatchToMainThread(NS_NewRunnableFunction(
            "SadimShieldService::Compile done",
            [holder, rv, raw, error = std::move(error)]() {
              if (NS_SUCCEEDED(rv) && raw) {
                nsCOMPtr<nsISadimShieldEngine> engine =
                    new SadimShieldEngine(raw);
                holder->MaybeResolve(engine);
                return;
              }
              if (raw) {
                sadim_shield_destroy(raw);
              }
              holder->MaybeRejectWithOperationError(
                  error.IsEmpty() ? "SShield could not compile the lists"_ns
                                  : error);
            }));
      });
  nsresult rv = NS_DispatchBackgroundTask(task.forget());
  if (NS_FAILED(rv)) {
    return rv;
  }
  promise.forget(aResult);
  return NS_OK;
}

NS_IMETHODIMP
SadimShieldService::Install(nsISadimShieldEngine* aEngine) {
  MOZ_ASSERT(NS_IsMainThread());
  NS_ENSURE_ARG(aEngine);
  // builtinclass: every nsISadimShieldEngine is a SadimShieldEngine.
  RefPtr<SadimShieldEngine> engine = static_cast<SadimShieldEngine*>(aEngine);
  StaticMutexAutoLock lock(sLock);
  sCurrent = engine;
  return NS_OK;
}

NS_IMETHODIMP
SadimShieldService::Uninstall() {
  MOZ_ASSERT(NS_IsMainThread());
  StaticMutexAutoLock lock(sLock);
  sCurrent = nullptr;
  return NS_OK;
}

NS_IMETHODIMP
SadimShieldService::GetCurrent(nsISadimShieldEngine** aResult) {
  StaticMutexAutoLock lock(sLock);
  RefPtr<SadimShieldEngine> engine = sCurrent.get();
  engine.forget(aResult);
  return NS_OK;
}

NS_IMETHODIMP
SadimShieldService::GetEnabled(bool* aResult) {
  *aResult = sEnabled;
  return NS_OK;
}

NS_IMETHODIMP
SadimShieldService::SetEnabled(bool aEnabled) {
  sEnabled = aEnabled;
  return NS_OK;
}

static void RequestTypeFor(ExtContentPolicyType aType, nsACString& aOut) {
  // adblock-rust's names (request.rs, cpt_match_type).
  switch (aType) {
    case ExtContentPolicyType::TYPE_CSP_REPORT:
      aOut.AssignLiteral("csp_report");
      break;
    case ExtContentPolicyType::TYPE_DOCUMENT:
      aOut.AssignLiteral("document");
      break;
    case ExtContentPolicyType::TYPE_SUBDOCUMENT:
      aOut.AssignLiteral("subdocument");
      break;
    case ExtContentPolicyType::TYPE_FONT:
      aOut.AssignLiteral("font");
      break;
    case ExtContentPolicyType::TYPE_IMAGE:
    case ExtContentPolicyType::TYPE_IMAGESET:
      aOut.AssignLiteral("image");
      break;
    case ExtContentPolicyType::TYPE_MEDIA:
      aOut.AssignLiteral("media");
      break;
    case ExtContentPolicyType::TYPE_OBJECT:
      aOut.AssignLiteral("object");
      break;
    case ExtContentPolicyType::TYPE_BEACON:
    case ExtContentPolicyType::TYPE_PING:
      aOut.AssignLiteral("ping");
      break;
    case ExtContentPolicyType::TYPE_SCRIPT:
      aOut.AssignLiteral("script");
      break;
    case ExtContentPolicyType::TYPE_STYLESHEET:
      aOut.AssignLiteral("stylesheet");
      break;
    case ExtContentPolicyType::TYPE_WEBSOCKET:
      aOut.AssignLiteral("websocket");
      break;
    case ExtContentPolicyType::TYPE_XMLHTTPREQUEST:
    case ExtContentPolicyType::TYPE_FETCH:
      aOut.AssignLiteral("xmlhttprequest");
      break;
    default:
      aOut.AssignLiteral("other");
      break;
  }
}

static uint32_t SitePermission(nsIURI* aURI, const OriginAttributes& aAttrs,
                               const nsACString& aType) {
  nsCOMPtr<nsIPermissionManager> permissions =
      components::PermissionManager::Service();
  if (!permissions) {
    return nsIPermissionManager::UNKNOWN_ACTION;
  }
  nsCOMPtr<nsIPrincipal> principal =
      BasePrincipal::CreateContentPrincipal(aURI, aAttrs);
  if (!principal) {
    return nsIPermissionManager::UNKNOWN_ACTION;
  }
  uint32_t permission = nsIPermissionManager::UNKNOWN_ACTION;
  if (NS_FAILED(permissions->TestPermissionFromPrincipal(principal, aType,
                                                         &permission))) {
    return nsIPermissionManager::UNKNOWN_ACTION;
  }
  return permission;
}

static bool IsOffForSite(nsIURI* aTopURI, const OriginAttributes& aAttrs) {
  return SitePermission(aTopURI, aAttrs, kSitePermission) ==
         nsIPermissionManager::DENY_ACTION;
}

// The user chose "Continue anyway" on this site's warning page in this
// session.
static bool ContinuedOnSite(nsIChannel* aChannel) {
  nsCOMPtr<nsIURI> uri;
  if (NS_FAILED(aChannel->GetURI(getter_AddRefs(uri))) || !uri) {
    return false;
  }
  nsCOMPtr<nsILoadInfo> loadInfo = aChannel->LoadInfo();
  return SitePermission(uri, loadInfo->GetOriginAttributes(),
                        kContinuePermission) ==
         nsIPermissionManager::ALLOW_ACTION;
}

/* static */
Maybe<SadimShieldRequest> SadimShieldService::MakeRequest(
    nsIChannel* aChannel) {
  MOZ_ASSERT(NS_IsMainThread());
  if (!sEnabled || !aChannel) {
    return Nothing();
  }
  RefPtr<SadimShieldEngine> engine;
  {
    StaticMutexAutoLock lock(sLock);
    engine = sCurrent.get();
  }
  if (!engine) {
    return Nothing();
  }

  nsCOMPtr<nsIURI> uri;
  if (NS_FAILED(aChannel->GetURI(getter_AddRefs(uri))) || !uri) {
    return Nothing();
  }
  if (!uri->SchemeIs("http") && !uri->SchemeIs("https") &&
      !uri->SchemeIs("ws") && !uri->SchemeIs("wss")) {
    return Nothing();
  }

  nsCOMPtr<nsILoadInfo> loadInfo = aChannel->LoadInfo();
  ExtContentPolicyType type = loadInfo->GetExternalContentPolicyType();
  bool topLevel = type == ExtContentPolicyType::TYPE_DOCUMENT;

  // A stand-in answers a blocked file with a data: redirect, and Firefox refuses one unless the channel's load info
  // allows it. The flag is set here, when the shield first sees the channel, as well as at the redirect itself:
  // Firefox lets WebExtensions set it at the start of a load, and a channel whose load info is snapshotted before
  // Apply runs would refuse the redirect however Apply is written (artifact fb92f5f, 2026-12-21: every stand-in
  // was blocked instead of answered). Setting it twice costs nothing.
  loadInfo->SetAllowInsecureRedirectToDataURI(true);

  // The site the user is on decides whether SShield is on.
  nsCOMPtr<nsIURI> topURI;
  if (topLevel) {
    topURI = uri;
  } else {
    (void)net::UrlClassifierCommon::GetTopWindowURI(aChannel,
                                                    getter_AddRefs(topURI));
  }
  if (topURI && IsOffForSite(topURI, loadInfo->GetOriginAttributes())) {
    return Nothing();
  }

  SadimShieldRequest request;
  request.mEngine = engine;
  request.mTopLevel = topLevel;
  if (NS_FAILED(uri->GetSpec(request.mUrl)) ||
      NS_FAILED(uri->GetAsciiHost(request.mHost)) || request.mHost.IsEmpty()) {
    return Nothing();
  }
  RequestTypeFor(type, request.mType);

  // The document that makes the request: the frame's document for a
  // subresource or a frame, the page itself for a page load.
  nsCOMPtr<nsIPrincipal> loading = loadInfo->GetLoadingPrincipal();
  if (!topLevel && loading && loading->GetIsContentPrincipal()) {
    (void)loading->GetAsciiHost(request.mSourceHost);
  }
  if (request.mSourceHost.IsEmpty() && topURI) {
    (void)topURI->GetAsciiHost(request.mSourceHost);
  }
  if (request.mSourceHost.IsEmpty()) {
    request.mSourceHost = request.mHost;
  }

  if (topLevel) {
    request.mThirdParty = false;
  } else {
    nsCOMPtr<mozIThirdPartyUtil> thirdPartyUtil =
        components::ThirdPartyUtil::Service();
    bool thirdParty = true;
    if (thirdPartyUtil &&
        NS_SUCCEEDED(thirdPartyUtil->IsThirdPartyChannel(aChannel, nullptr,
                                                         &thirdParty))) {
      request.mThirdParty = thirdParty;
    }
  }
  return Some(std::move(request));
}

/* static */
void SadimShieldService::Classify(const SadimShieldRequest& aRequest,
                                  SadimShieldResult& aResult) {
  if (aRequest.mEngine) {
    aRequest.mEngine->Check(aRequest, aResult);
  }
}

static void Notify(nsIChannel* aChannel, const nsCString& aNote) {
  nsCOMPtr<nsIObserverService> obs = services::GetObserverService();
  if (obs && !aNote.IsEmpty()) {
    obs->NotifyObservers(aChannel, kActedTopic,
                         NS_ConvertUTF8toUTF16(aNote).get());
  }
}

/* static */
bool SadimShieldService::Apply(nsIChannel* aChannel,
                               const SadimShieldResult& aResult) {
  MOZ_ASSERT(NS_IsMainThread());
  const uint32_t flags = aResult.mFlags;
  if (!aChannel || !(flags & (SADIM_SHIELD_BLOCK | SADIM_SHIELD_REWRITE))) {
    return false;
  }
  nsCOMPtr<nsIHttpChannel> http = do_QueryInterface(aChannel);

  if ((flags & SADIM_SHIELD_REDIRECT) && http && !aResult.mTopLevel) {
    // A stand-in (an empty script, a one-pixel image) keeps pages that wait
    // for the blocked file working. Firefox lets only WebExtensions redirect
    // a script to data:, by a flag on the load info; Sadim sets it the same
    // way WebExtensions do (toolkit/components/extensions/webrequest).
    // RedirectTo reads the flag, so it has to be set before the redirect and
    // not after: set afterwards, every stand-in was refused and the file was
    // stopped instead.
    nsCOMPtr<nsIURI> standIn;
    if (NS_SUCCEEDED(NS_NewURI(getter_AddRefs(standIn), aResult.mRedirect))) {
      nsCOMPtr<nsILoadInfo> loadInfo = aChannel->LoadInfo();
      if (loadInfo) {
        loadInfo->SetAllowInsecureRedirectToDataURI(true);
      }
      nsresult rv = http->RedirectTo(standIn);
      if (NS_SUCCEEDED(rv)) {
        Notify(aChannel, aResult.mNote);
        return true;
      }
      // Said out loud, because a stand-in that is refused and a rule that only blocks look the same on the page.
      NS_WARNING(nsPrintfCString(
                     "Sadim shield: stand-in redirect to data: refused (0x%08x), "
                     "the file is stopped instead",
                     static_cast<unsigned int>(rv))
                     .get());
    }
    // Fall through: stop it instead.
  }

  if (flags & SADIM_SHIELD_BLOCK) {
    if (aResult.mTopLevel) {
      // Only a harmful-site rule, a dangerous-site entry or an emergency rule
      // stops a page load (sadim_shield_core decides). Firefox shows its
      // warning page: the deceptive-site page for a dangerous site, the
      // harmful-site page for the rest. Its "Continue anyway" reloads the
      // page without classification and sets kContinuePermission, which lets
      // the site's later pages load for the session.
      if (ContinuedOnSite(aChannel)) {
        return false;
      }
      const nsresult error = (flags & SADIM_SHIELD_DANGEROUS)
                                 ? NS_ERROR_PHISHING_URI
                                 : NS_ERROR_HARMFUL_URI;
      // The provider name lets BlockedSiteChild.sys.mjs show SShield's own
      // words and links on the page (patches/0163-sadim-dangerous-page.patch).
      net::ChannelClassifierUtils::SetBlockedContent(
          aChannel, error, "sadim-shield"_ns, "sadimshield"_ns, ""_ns);
      nsCOMPtr<nsIHttpChannelInternal> internal = do_QueryInterface(aChannel);
      if (internal) {
        (void)internal->CancelByURLClassifier(error);
      } else {
        (void)aChannel->Cancel(error);
      }
      Notify(aChannel, aResult.mNote);
      return true;
    }
    // The same path as Firefox's tracking protection, so the tab's content
    // blocking log and Firefox's web compatibility shims see the block.
    net::ChannelBlockDecision decision = net::ChannelBlockDecision::Allowed;
    net::ChannelClassifierUtils::MaybeBlockChannel(
        aChannel, "sadim-shield"_ns, "sadim-shield"_ns, NS_ERROR_TRACKING_URI,
        nsIWebProgressListener::STATE_REPLACED_TRACKING_CONTENT,
        nsIWebProgressListener::STATE_ALLOWED_TRACKING_CONTENT, &decision);
    if (decision == net::ChannelBlockDecision::Allowed) {
      return false;
    }
    Notify(aChannel, aResult.mNote);
    return true;
  }

  if ((flags & SADIM_SHIELD_REWRITE) && http) {
    nsCOMPtr<nsIURI> current;
    nsCOMPtr<nsIURI> rewritten;
    bool same = false;
    if (NS_SUCCEEDED(aChannel->GetURI(getter_AddRefs(current))) &&
        NS_SUCCEEDED(NS_NewURI(getter_AddRefs(rewritten), aResult.mRewritten)) &&
        (rewritten->SchemeIs("http") || rewritten->SchemeIs("https")) &&
        NS_SUCCEEDED(current->Equals(rewritten, &same)) && !same &&
        NS_SUCCEEDED(http->RedirectTo(rewritten))) {
      Notify(aChannel, aResult.mNote);
      return true;
    }
  }
  return false;
}

}  // namespace mozilla
