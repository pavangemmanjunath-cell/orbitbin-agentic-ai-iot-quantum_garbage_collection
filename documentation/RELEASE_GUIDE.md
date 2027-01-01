# Release guide

For the maintainer. A release is made only by the owner, after the checks below.

## Before a release

1. Update `version` in `package.json` and `CITATION.cff`, and add the section to
   `CHANGELOG.md` and `RELEASE_NOTES.md`.
2. Run every check, and write the results into [REPRODUCIBILITY.md](REPRODUCIBILITY.md):

   ```sh
   npm ci --prefix frontend
   pip install -r backend/requirements-dev.txt
   npm test                      # unit tests and Python tests
   npm run test:integration      # three sites and the server, in Chrome, no real key
   node tools/deploy_vercel.mjs --key-file /path/outside/key.env   # build and secret scan
   ```

3. Publish the sites (`node tools/deploy_vercel.mjs --deploy`), then run the real-model check
   and the challenge's conformance checker on the live addresses.
4. Check that nothing private is tracked:

   ```sh
   git ls-files | grep -Ei '\.env|\.pem|\.key|api_key|KEY\.txt' && echo STOP
   git grep -nE 'sk-ant-|sk-or-v1-|sk-proj-|otk_v1_|AKIA|PRIVATE KEY' -- . ':!tools/deploy_vercel.mjs' ':!.github/workflows/ci.yml' ':!tests/keycrypto.test.mjs' && echo STOP
   ```

## Tag and release

```sh
git tag -a v1.1.0 -m "OrbitBin 1.1.0"
git push origin v1.1.0
```

Then create the GitHub release from the tag, with the text of `RELEASE_NOTES.md` for that
version. Do not attach build folders; the source archive is enough.

## Archiving (optional)

A DOI can be minted by connecting the repository to Zenodo before making the release. Only
after Zenodo has issued a DOI, add it to `CITATION.cff` and the README. Never write a DOI that
has not been issued.

## After the challenge

The owner's test key for the challenge is to be revoked at the provider after 19 January 2027.
Keys are never stored in this repository, so nothing in it needs to change.
