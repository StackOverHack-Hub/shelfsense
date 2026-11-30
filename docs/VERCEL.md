# Deploy ShelfSense on Vercel

The project root is the Vercel root directory. `vercel.json` builds the static
Next.js app in `web/out`. Vercel serves these files from its CDN. Requests to
`/v1/*`, `/health`, `/metrics`, and `/openapi.json` use `api/index.py`.

Set `SHELFSENSE_SESSION_SECRET` to a random secret of at least 32 characters in
the production and preview environments. Keep this value private. Use the same
value on all instances of one deployment. A change to the value invalidates open
sessions. The Python version is set to 3.12 in `.python-version`.

Link the GitHub repository in Vercel. Use `main` as the production branch.
The root configuration supplies the install command, build command, and output
directory. Push a commit to start a build. Check `/health` after deployment.
Then open the home page and complete a sample request.

## Sessions

Vercel functions do not share server memory. The API returns a signed
`session_token` when a session starts and after each update. The web client keeps
the latest token in memory. It sends that token in the next request body. API
clients must do the same. For a session GET request, use the `X-Session-Token`
header. The token expires after 15 minutes without an update.

The token contains the input words, search result IDs, and session state. It is
signed, not encrypted. Do not put credentials in shopper input. The signing
secret stays on the server. The API checks the signature before it restores
state. A new function instance can continue the session with the same search
count and commit policy.

The server restores the parser from saved words and cached catalogue results.
This adds work to each update. Native Python and Docker deployments keep their
existing session registry and do not use these tokens.

Finish and delete clear the web client's token. There is no central token
revocation store. A copied token can be used again until it expires. Use a
shared database if the application needs single-use tokens, global session
limits, or immediate revocation. Metrics and rate limits apply to each function
instance. They are not global totals or limits.

## Optional services

The demo works with local catalogue search. Set `REZOLVE_API_KEY` and the other
Rezolve settings only when a configured semantic search service is available.
See [the agent guide](../agent/README.md#rezolve-labs-fallback).

Submission files, local environment files, dependencies, and build output are
excluded from source uploads by `.vercelignore`. Both demo catalogues and their
sample requests must stay in the Python function bundle.
