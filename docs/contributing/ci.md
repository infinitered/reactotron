---
name: Running Tests on Untrusted Forks
sidebar_position: 99
---

# Running CI Scripts on Untrusted Forks

Untrusted forks could contain malicious code to mine cryptocurrency, steal secrets, or otherwise harm the CI server.

For PRs from untrusted forks, to run the CI scripts, we need to:

1. Review the code to ensure that it is safe to run on the CI server.
2. If the code is safe, push the commits to a branch on the main repository, where the CI scripts can be run. Use the `ci:trust` script or the Trust Fork PR workflow.
3. Once the tests have run, the status of the PR will be updated automatically (because the commits are the same).

:::warning

A trusted commit runs with the main repository's access. Review every file it changes, including `.circleci/config.yml` and `.github/workflows`. A workflow that a PR adds can run as soon as you push it with `ci:trust`, with a token that can write to the repository.

:::

If the PR branch is behind `master`, update it before you review it. CircleCI builds with the branch's own `.circleci/config.yml`, and reports nothing on the PR if that file is invalid.

## Using the ci:trust script

1. Copy the name of the branch from the PR.
   ![Copy Fork Branch](./images/ci-copy-fork-branch.png)
2. From your local clone of the main repository, run the `ci:trust` script.
   ```bash
   yarn ci:trust <fork-username>:<branch-name>
   ```
3. The branch will be pushed and the tests will run
   ![CI Tests Running](./images/ci-tests-running.png)

## What does ci:trust do?

The `ci:trust` script does the following:

1. Adds and fetches the untrusted fork as a temporary remote in your local repository.
2. Pushes the specific branch from the untrusted fork to a designated temporary branch in your original repository.
3. Pushing to a local branch triggers the continuous integration (CI) tests on the commits of the branch.
4. Because the commits are the same, the status of the PR will be updated automatically.

### Notes

1. The ci:trust script will only work if you have write access to the main repository. This prevents malicious users from running the script on the main repository.
2. The ci:trust script pushes the commits to a branch called `temp-ci-trusted-fork`.

:::warning

The `temp-ci-trusted-fork` branch will be deleted and recreated if it already exists. This allows the script to
clean up its own temporary branches.

:::

## Using the Trust Fork PR workflow

This needs write access to the main repository, but no local clone.

1. Review the PR's latest commit and copy its full SHA.
2. Open **Actions**, select **Trust Fork PR**, and choose **Run workflow**.
3. Enter the PR number and the SHA. The workflow fails if the PR has moved to another commit.

The workflow pushes the commits to a `temp-ci-trusted-fork-<timestamp>-<run id>` branch. The **Cleanup Trusted Branch** workflow runs hourly and deletes these branches after 24 hours. To delete all of them now, run **Cleanup All Temp Trusted Branches**.

GitHub refuses the workflow's push if the PR changes files in `.github/workflows`. Use the `ci:trust` script for those, after you review them.
