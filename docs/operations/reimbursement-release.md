# Reimbursement term sheets

The Term Sheet Creator submits reimbursement requests to the existing authenticated deal-analysis endpoint. Its server-only configuration is `T1F_REIMBURSEMENT_POLICY_V1`. Without a valid configuration, this scenario returns a review message without loan amounts or export actions. Ordinary purchase and refinance do not use this configuration.

For release, scope the internally verified configuration to the intended Vercel project's **Production** environment as a sensitive value before building the deployment. Keep it out of Git, PR descriptions, test fixtures, browser bundles, logs and ordinary PR preview environments. CI uses an intentionally fictitious profile; it is not a usable production default.

After testing, release through the project's normal pull request workflow. Verify the domain points to the merged revision and, using a signed-in rep session, check a synthetic qualifying deal and a review case under **Refinancing a property they own → Reimbursing a recent purchase**. The exported indicative sheet should distinguish initial funds, payoff, proceeds before fees, future reserves and total loan. Editing quote inputs must invalidate the export.
