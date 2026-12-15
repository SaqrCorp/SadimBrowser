# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

# The intercepted-connection error page: Mozilla runs the certificate store Sadim uses, but Mozilla does not
# back Sadim, so Mozilla is named as the store's keeper only.

cert-error-mitm-mozilla = { -brand-short-name } uses the certificate authority (CA) store run by the non-profit Mozilla, which is completely open. The CA store helps ensure that certificate authorities are following best practices for user security.

# The error pages' titles and the certificate warning, in plainer words than Firefox's. "Advanced" hid what the
# section holds; it is "Details". Ids are Firefox's.

connectionFailure-title = Can’t connect to this site
netTimeout-title = The site took too long to answer
proxyConnectFailure-title = The proxy server refused the connection
fp-certerror-body-title = Be careful: this connection has a security problem
# The tab's title, in sentence case as every Sadim label (Firefox: "Warning: Security Risk").
fp-certerror-page-title = Security problem
fp-certerror-intro = { -brand-short-name } found a security problem with <strong>{ $hostname }</strong>. Someone pretending to be this site could try to steal card details, passwords or emails.
fp-certerror-advanced-button = Details
fp-certerror-hide-advanced-button = Hide details
fp-certerror-advanced-title = Details
fp-certerror-why-site-dangerous = Why does this site look dangerous?
fp-certerror-what-can-you-do = What can you do?
fp-certerror-self-signed-why-dangerous-body = Sites prove who they are with a certificate from a certificate authority. This site’s certificate is self-signed: no recognized authority issued it, so { -brand-short-name } does not trust it by default.
fp-certerror-self-signed-what-can-you-do-body = Not much. The problem is most likely on the site itself.
fp-certerror-self-signed-important-note = Note: on a company network, your IT team may use self-signed certificates. Ask them to confirm that this one is theirs.
fp-certerror-return-to-previous-page-recommended-button-2 = Go back (recommended)
    .accesskey = G
fp-certerror-override-exception-button-2 = Continue to { $hostname } (risky)
    .accesskey = C
fp-cert-error-code = Error code: { $error }
