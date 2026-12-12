/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#ifndef mozilla_SadimShield_h
#define mozilla_SadimShield_h

#include "mozilla/Maybe.h"
#include "mozilla/Mutex.h"
#include "mozilla/RefPtr.h"
#include "nsISadimShield.h"
#include "nsString.h"

class nsIChannel;
struct SadimShieldFFIEngine;

namespace mozilla {

class SadimShieldEngine;

// What Necko knows about a request, gathered on the main thread and checked
// on the URL classifier's thread. Holds the engine it was made with, so an
// update that lands meanwhile does not change the answer half way.
struct SadimShieldRequest {
  RefPtr<SadimShieldEngine> mEngine;
  nsCString mUrl;
  nsCString mHost;
  nsCString mSourceHost;
  nsCString mType;
  bool mThirdParty = true;
  // A page load in a tab (not a frame): stopped only by a harmful-site rule,
  // with the harmful-site page.
  bool mTopLevel = false;
};

// The engine's answer for one request. mFlags uses sadim_shield_ffi.h's
// SADIM_SHIELD_* bits; 0 means nothing to do.
struct SadimShieldResult {
  uint32_t mFlags = 0;
  bool mTopLevel = false;
  nsCString mRedirect;
  nsCString mRewritten;
  nsCString mNote;
};

class SadimShieldEngine final : public nsISadimShieldEngine {
 public:
  NS_DECL_THREADSAFE_ISUPPORTS
  NS_DECL_NSISADIMSHIELDENGINE

  explicit SadimShieldEngine(SadimShieldFFIEngine* aEngine);

  // Any thread.
  void Check(const SadimShieldRequest& aRequest, SadimShieldResult& aResult);

 private:
  ~SadimShieldEngine();

  // adblock-rust is built with `single-thread` in Gecko: one caller at a time.
  Mutex mLock MOZ_UNANNOTATED;
  SadimShieldFFIEngine* mEngine;
};

class SadimShieldService final : public nsISadimShield {
 public:
  NS_DECL_ISUPPORTS
  NS_DECL_NSISADIMSHIELD

  static already_AddRefed<SadimShieldService> GetSingleton();

  // Main thread. Nothing when SShield is off, has no engine, the request is
  // not http(s) or ws(s), or the user turned SShield off for the site.
  static Maybe<SadimShieldRequest> MakeRequest(nsIChannel* aChannel);

  // Any thread.
  static void Classify(const SadimShieldRequest& aRequest,
                       SadimShieldResult& aResult);

  // Main thread. Stops, answers with a stand-in or rewrites the channel as
  // the result says, and tells the site panel. Returns true when it stopped
  // or redirected the channel.
  static bool Apply(nsIChannel* aChannel, const SadimShieldResult& aResult);

 private:
  SadimShieldService();
  ~SadimShieldService() = default;
};

}  // namespace mozilla

#endif  // mozilla_SadimShield_h
