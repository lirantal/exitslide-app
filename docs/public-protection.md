# Public session abuse protections

The frontend Worker checks anonymous rating submissions before forwarding them to the private D1-backed Worker. Rating enforcement uses both a session and network budget and an independent session-wide budget. Public pages and slide redirects have independent measurement budgets. A depleted measurement budget never blocks the attendee from loading a page or opening the slides.

| Surface | Counter key and allowance | When exceeded or unavailable |
| --- | --- | --- |
| Anonymous rating write, network budget | Session UUID plus transient Cloudflare connecting IP. Up to 300 requests in a 60-second window, including a burst up to the remainder of that window. Shared Wi-Fi users contribute to the same budget for that session. | An exceeded budget returns HTTP 429 and `Retry-After: 60`. If the limiter fails, the rating returns a temporary error before forwarding. |
| Anonymous rating write, session budget | Session UUID across networks. Up to 900 requests in a 60-second window, including a burst up to the remainder of that window. Checked after the network budget. | Observe mode records a would-throttle count and lets the rating through. Enforce mode returns HTTP 429 or a temporary error if the limiter is unavailable. |
| Public session page | `session_views` and session UUID. Up to 1,500 measured views per 60 seconds, including a burst up to the remainder of that window. | In enforce mode an over-budget request serves the page without recording a view. If the limiter is unavailable, the page still opens without recording. |
| Get slides | `slide_clicks` and session UUID. Up to 1,500 measured clicks per 60 seconds, including a burst up to the remainder of that window. | In enforce mode an over-budget request redirects without recording a click. If the limiter is unavailable, the redirect still works without recording. |
| Hosted WorkOS sign-in and sign-up | WorkOS serves the hosted flow. ExitSlide starts it and handles the callback. | The public session budgets do not apply. Authentication failures follow the existing sign-in flow. |
| Signed-in session mutations | A verified WorkOS session, Start's CSRF middleware, and backend ownership checks protect the mutation. | The public session budgets do not apply. Requests that fail auth or ownership checks are rejected. |

Workers rate limits apply at each Cloudflare location and are eventually consistent. These counts are traffic budgets, not unique attendee counts. Bot and preview signals, prefetches, and non-navigation requests do not consume engagement budgets. Retrying a rating uses the same submission ID and score, so a lost response cannot create a second D1 row. MCP and photo upload protections belong to #20 and #30.

## Observe and enforce

The production build defaults to observe mode for new budgets. The existing rating network budget stays active. In observe mode, check `exitslide_public_limits` in Workers Analytics Engine after real event traffic, including at least one shared-network event. The dataset is created on its first write, and the account retains only the route and outcome in each point. The limiter's network key stays in Cloudflare's rate-limit service. The application does not send it to the backend or telemetry.

```sql
SELECT index1 AS surface,
       blob1 AS outcome,
       SUM(_sample_interval) AS requests
FROM exitslide_public_limits
WHERE timestamp >= NOW() - INTERVAL '7' DAY
GROUP BY surface, outcome
```

Review `observe_session_throttled` for ratings and `observe_throttled` for page and slide measurement. If regular event traffic trips a budget, raise the relevant limit in `frontend/cloudflare.config.ts` and repeat observation. When the budgets fit, set the `EXITSLIDE_ABUSE_MODE` GitHub repository variable to `enforce` and run the normal production deployment. Confirm the deployment and live smoke, then review `throttled`, `session_throttled`, and limiter failure outcomes. Remove the variable or set it to `observe`, then redeploy to roll back the new enforcement.

## Cloudflare zone rules

The Free Website plan supports one IP-based rate-limiting rule using a ten-second window. After observing event traffic, use that rule for clearly excessive public page reads. Match the path prefix `/s/` and exclude paths ending in `/slides`, `/slides/`, and `.png` so this rule cannot limit slide redirects or share images. Begin at 500 page reads from one IP in ten seconds and a ten-second mitigation window. Review the rule's Security Events during rollout. Disable the rule if it affects normal attendees. The Free rule has no log-only rate-limiting action, so use the Worker observation and a test route before enforcement.

[Workers rate limits](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/) · [WAF rate-limiting availability](https://developers.cloudflare.com/waf/rate-limiting-rules/) · [Workers Analytics Engine](https://developers.cloudflare.com/analytics/analytics-engine/)
