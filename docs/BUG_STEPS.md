# Bug steps

For an issue with the `type:bug` label. These steps add to steps 5 to 8 of [.claude/commands/work-issue.md](../.claude/commands/work-issue.md); they don't replace them.

### Check the report

Before planning, read the issue's "Steps to reproduce" and "Expected result" sections. If either is missing, empty, says `_No response_`, or still holds the template's example text (such as "1. Open the app, 2. Change a setting, 3. Reload the page"), you can't tell what to fix. That's a blocking question: comment on the issue asking for the missing section, add the `needs-human` label, release the lock and stop without changing anything.

### Reproduce it on `main`

Still before planning, reproduce the bug on an up-to-date `main`: follow the steps to reproduce in the app (`npm run dev`), or with a test, and check that you get the "Actual result" rather than the "Expected result". If you can't reproduce it, stop without changing code: that's a blocking question too. Comment on the issue with what you did and what happened, add `needs-human`, release the lock and stop. Otherwise you could write a test that passes before and after a change, and "fix" something that wasn't broken.

### Show the failing test

PRs are squash-merged, so the history on `main` can't show that a test failed before the fix. Show it in the PR instead:

1. Write a test that reproduces the bug, run it, and check it fails for the reason the issue describes. Save the failing output.
2. Commit that test on its own, before any fix: `test: reproduce <the bug> (#<issue>)`.
3. Push the branch and open the PR as a draft (`gh pr create --draft`), so CI runs on that commit. CI runs only on pull requests, not on pushes to other branches. Wait for the check to fail with `gh pr checks <PR number> --watch`. Don't push again while it runs: a new push cancels the run.
4. Commit and push the fix. The test must now pass, locally and in CI. This expected failure doesn't count towards the 3 failed attempts in "Fixing your own PR".
5. Mark the PR ready with `gh pr ready`, unless it has open questions (step 6).

In the PR's "How it was tested" section, quote the failing output from step 1 and link the failed CI run from step 3. If `agentTicksCheckboxes` is `true`, tick the bug template's "A test reproduces the bug and now passes" box only with that evidence, and give it in "Issue checkboxes".
