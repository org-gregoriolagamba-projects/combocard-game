// The step of the workflow "Hotfix auto sync main -> develop": after a hotfix is merged on main, it opens the pull request that
// brings main into develop (if one is not open already). `github` is the client that actions/github-script gives, built with the
// personal token (the pull requests opened with the token of the workflow do not start the CI).
// Tested by hotfix-sync.test.cjs.

module.exports = async function hotfixSync({ github, context, core }) {
  const pr = context.payload.pull_request;
  const { owner, repo } = context.repo;
  core.info(`Hotfix merged: ${pr.html_url}`);

  // 1. Is a pull request main -> develop already open?
  const { data: aperte } = await github.rest.pulls.list({
    owner,
    repo,
    state: "open",
    base: "develop",
    head: `${owner}:main`,
  });

  if (aperte.length > 0) {
    core.info(`Sync PR already exists: ${aperte[0].html_url}`);
    return;
  }

  // 2. Open it
  const { data: sync } = await github.rest.pulls.create({
    owner,
    repo,
    base: "develop",
    head: "main",
    title: `Sync main into develop (hotfix #${pr.number})`,
    body: `Questa PR è stata creata automaticamente dopo il merge di un hotfix. Hotfix PR: ${pr.html_url} ⚠️ Questa PR fa parte integrante del workflow hotfix.`,
  });

  core.info(`Sync PR created: ${sync.html_url}`);
};
