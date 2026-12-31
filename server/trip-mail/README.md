# trip-mail

A person forwards a hotel or flight confirmation to their own address, `trip-<id>@stayodds.com`. This Cloudflare Worker turns the email into plain text, locks it with that phone's public key and keeps it until the phone collects it. Only the phone can open it.

**Live since 31 December 2026** at `https://trip-mail.stayodds.com`, on Oliver's own Cloudflare account (free plan). To deploy again, in this folder: `npx wrangler deploy --profile stayodds`. The default login on the Mac belongs to another project: never use it here. DNS and the catch-all rule can only be changed in the dashboard. The old DNS settings are saved outside the repo, and Squarespace has a button to go back.

## What is stored, and for how long

| What | How long |
| --- | --- |
| The box: the phone's public key, a hash of its token and the time of the last refresh | 400 days after the app last refreshed it |
| A waiting mail: the locked text and the time it arrived | Until the phone deletes it, 7 days at most |

Each box has its own small store (a Cloudflare Durable Object), so changes show at once. When a box is deleted or runs out, all of its storage goes. A mail or a request to a wrong address stores nothing.

The Worker does not store or log the text, the sender or the subject in readable form. Attachments are thrown away unread. To stop abuse, calls are counted per internet address for a minute, using a one-way code of the address that changes every day. We do not store or log it.

Cloudflare's own safety copy lets the account owner [turn a box back to any moment of the past 30 days](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/). It holds only what the table lists, so the mail in it is still locked.

**Cloudflare itself keeps more.** Its Email Routing records show the sender, recipient and subject of each email to the account owner for [31 days](https://developers.cloudflare.com/analytics/graphql-api/tutorials/querying-email-routing/). We found no switch to turn that off. The privacy page must say so.

## Try it on this computer

No account needed.

```
npm install
npm test
npm run typecheck
npm run check
```

`npm run check` builds the Worker without sending it anywhere. `npm run typecheck` makes `worker-configuration.d.ts`, which git ignores.

## Go live

1. **Cloudflare account.** Sign up at dash.cloudflare.com. Read "Limits" below before choosing Free or Paid.
2. **Add the domain.** In Cloudflare choose Add a domain, `stayodds.com`. Compare its list of DNS records with the ones at Squarespace and add any that are missing. On 31 Dec 2026 the public ones were:
   - four A records for `stayodds.com`: 185.199.108.153, 185.199.109.153, 185.199.110.153, 185.199.111.153 (GitHub Pages)
   - CNAME `www` to `spinstorms.github.io`
   - TXT `google-site-verification=...` (copy it exactly)
   - TXT `_dmarc` with `v=DMARC1; p=reject; ...`
   - TXT `v=spf1 -all` (step 4 replaces this one)

   Copy any other records you see at Squarespace too. Set the A and CNAME records to "DNS only" (grey cloud) so the website works exactly as before.
3. **Change the nameservers** at Squarespace to the two that Cloudflare shows. Wait until Cloudflare says the domain is active, then check that stayodds.com still opens.
4. **Turn on Email Routing.** Compute, Email Service, Email Routing, Onboard Domain, `stayodds.com`. Cloudflare adds the MX, SPF and DKIM records. There must be only one SPF record, so remove the old `v=spf1 -all`.
5. **Sign in.** In this folder: `npx wrangler login`.
6. **Deploy.** `npm run deploy`. This also makes the storage. It prints the web address the app must call. For an address on our own domain, use the `routes` line at the end of `wrangler.jsonc` first.
7. **Send all mail to the Worker.** Email Routing, Routing Rules, Catch-all rule: make it Active, Action "Send to a Worker", choose `trip-mail`, Save. Any normal address such as `hello@stayodds.com` needs its own rule, or the Worker refuses it.
8. **Test.** Make a box from the app, forward a booking to its address and see it arrive.

Leave logs and traces off in `wrangler.jsonc`: Cloudflare's own log line for an email can carry the addresses.

## The interface

- `POST /box` with `{"pub", "tokenHash"}` answers `{"id"}`. 409 if the box belongs to another token.
- `GET /mail/<id>` answers `{"mails": [{"k", "at", "box"}]}`, oldest first.
- `DELETE /mail/<id>/<k>` and `DELETE /box/<id>` answer 204.
- All but the first need `Authorization: Bearer <token>`. Wrong token 401, unknown box 404, too many calls 429 (10 a minute for `POST /box`, 60 for the rest). Errors are `{"error"}`. 503 means try again later.
- `box` is base64 of a 32 byte public key, a 24 byte nonce and the ciphertext (`nacl.box`). Inside is JSON: `v`, `from` (address only), `subject`, `date`, `text`.

An email is refused for good, and the sender gets a bounce, if the address is unknown, 20 mails are already waiting, it is over 10 MB or it cannot be read. If something breaks on our side, the handler fails on purpose: Cloudflare then [tells the sender's server to try again later](https://developers.cloudflare.com/email-service/api/route-emails/email-handler/).

## Limits of the free plan

- [Durable Objects](https://developers.cloudflare.com/durable-objects/platform/pricing/): 100,000 requests, 100,000 rows written and 5 million rows read a day, 5 GB stored, for everybody together. Past a limit, calls fail until 00:00 UTC.
- [Workers](https://developers.cloudflare.com/workers/platform/limits/): 100,000 requests a day and 10 ms of processor time each.
- Reading and locking an email takes more than 10 ms: about 24 to 64 ms for the first one on a Mac, 3 to 44 ms after that. So it runs in the Durable Object, where the [limits page](https://developers.cloudflare.com/durable-objects/platform/limits/) gives 30 seconds. That page also says the normal Workers limits apply, so check it with real emails on the free plan. The paid plan (from $5 a month) removes the doubt.
