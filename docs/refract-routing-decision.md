# Refract as a Cosmic Pr-xy provider

**Decision:** Do not switch the default or enable an Option 1 document route yet. Refract's public site responds, but the three references do not establish a working transport or navigation contract for other sites to use.

| Observation | Implication for Cosmic |
| --- | --- |
| Refract's public root rendered the Numera practice shell. | A top-level link is possible, but it is not a document route and doesn't forward the user's destination. |
| The proposed Refract deep link for `https://example.com/` rendered “Not Found” on a fresh request. | A URL string alone is not enough to start the upstream controller and its service worker. Counting a shell response as success would make Option 1 appear connected when it isn't. |
| `desync-refract-definitive.md` cites the advertised relay; `desync-refract-complete.md` reports that the actual browser used a different socket namespace, did not produce a verified deep link, and exchanged frames it did not decode. | The config response and a successful WebSocket upgrade do not prove that Cosmic could load a page or that the relay is supported for external integrations. |
| `desync-refract-complete.md` also recorded `X-Frame-Options: SAMEORIGIN` and `frame-ancestors 'self'`. | If still present, those headers rule out embedding the Refract UI in Cosmic. A normal new tab is distinct from a Pr-xy integration. |
| `cloudfront-proxy-routing.md` describes a separate deployment where the navigation runtime lives in the upstream page and service worker, while CloudFront can return the same shell for unrelated paths. | Its paths and messages aren't a Refract API. A CSS/HTML rewrite or HTTP forwarding rule would not supply the missing browser state. |

For a free, hosted integration without running another relay, the missing piece is a provider-supported launch URL, embed, or document API for `refract.best`. Test it from a fresh browser before using it: send an innocuous test URL, verify the actual response contains a unique marker rather than a shell, and repeat without a preexisting Refract service worker or session. Keep Cosmic cookies and authorization headers on Cosmic, and don't change the default until that check passes. Merely opening the root or getting an upgrade on a socket is not the acceptance test.
