# Run and publish OrbitBin

## On your own computer

| Command | What starts |
| --- | --- |
| `start-orbitbin.bat` (Windows) | Back end and front end together at http://localhost:8080: the Python server serves the three sites, `/api` and `/mcp` |
| `start-orbitbin.bat static` | The front end alone (no Python needed); each browser keeps its own demo world |
| `npm run build` then `npm start` | The same as the first line, on any system (`python3` instead of `python` where needed) |
| `npm run build` then `npm run serve` | The same as the second line |

No AI key is needed to start. Visitors add their own, encrypted, under "Your AI key".

## Publish on Vercel: three sites on three addresses

This is how the public demo runs. Each site is a separate Vercel project, so each has its own
origin, and the sites call each other as the challenge intends.

1. Install the Vercel CLI and sign in: `npm i -g vercel`, `vercel login`.
2. Put your team and project names in `deploy.vercel.json`:

   ```json
   {
     "scope": "your-team",
     "city": { "project": "orbitbin", "url": "https://orbitbin-alpha.vercel.app" },
     "energy": { "project": "orbitbin-energy", "url": "https://orbitbin-energy.vercel.app" },
     "hauler": { "project": "orbitbin-greenlane", "url": "https://orbitbin-greenlane.vercel.app" }
   }
   ```

   A project's address is chosen by Vercel; if a name is taken, put the address Vercel gave
   you and deploy again, so the sites name each other correctly.
3. Check without publishing: `node tools/deploy_vercel.mjs`. It builds into `.deploy/`,
   writes each site's `vercel.json` (security headers, CORS on the public agent files) and
   scans every file for secrets. Add `--key-file <path outside the project>` to also search
   for your exact key.
4. Publish: `node tools/deploy_vercel.mjs --deploy`, or `deploy-vercel.bat` on Windows, which
   runs the tests first.

No secret is needed on Vercel: the sites hold no key and call no model themselves.

## Publish the server version (Docker)

```sh
docker build -t orbitbin --build-arg SITE=https://your-address.example .
docker run -p 8080:8080 -v orbitbin-data:/data -e HTTPS=1 orbitbin
```

Put it behind an https proxy and set `HTTPS=1`, so the sign-in cookie is marked `Secure`. The
first start prints the demo passwords once, in the container log.

## GitHub Pages (one address)

`.github/workflows/pages.yml` can publish all three sites under one address. It runs only when
started by hand (Actions → pages → Run workflow). On one address the partner calls need no
consent card, so three addresses show the agentic web better.

## After publishing

```sh
git clone https://github.com/cognizant-ai-labs/agentic-web
node agentic-web/conformance/check_site.mjs https://orbitbin-alpha.vercel.app/
node tools/test_agents.mjs --live --key-file /path/outside/the/project/key.env
```
