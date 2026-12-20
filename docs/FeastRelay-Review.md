# Security and cost review

Evidence comes from the supplied deployment logs and the reviewed code. Live AWS policies and invoices still need console inspection. Monitoring and backup changes are out of scope for this release.

## Priority findings

| Priority | Evidence and impact | Action or acceptance check |
|---|---|---|
| High | Legacy release scripts omit the DynamoDB driver. A later release could serve an empty in-memory dataset. | Retire them from deployment use. The new script checks production settings and preserves runtime.env. |
| High | Judge credentials grant shared access. An authorized user can modify the shared demo. | Keep credentials out of public documentation, share privately, rotate after judging and use synthetic data. Require individual identities and role checks before real use. |
| High | The original S3 release included runtime.env. Current bucket access is unverified. | Inspect S3 permissions and object versions. Keep Block Public Access enabled and review grants. Remove obsolete artifacts only after confirming rollback needs. Rotate any secrets found exposed. |
| High | EC2 SSH source changed during hotspot troubleshooting. Current inbound rules are unknown. | Inspect every attached security group. Limit TCP 22 to your current public IPv4 /32 or other approved admin network. Check IPv6 and remove broad duplicate SSH grants. Keep an existing SSH connection open while testing a second one. |
| Medium | HTTPS, authenticated API and public health denial were observed. | Run the review script again. Expect HTTPS 200, anonymous donations 401 and public health 403. Allow public web traffic on 80 and 443. Keep 3000, 3080, 3081 and 5173 private. |
| Medium | IMDSv2 worked during setup. Token enforcement remains unknown. | In EC2 check metadata options for required tokens. Verify role compatibility before changing anything. Inspect effective IAM policies including inline and inherited grants. Scope the runtime role to needed operations on the FeastRelay table. |
| Medium | One EC2 host serves the whole demo. The IP is used for HTTPS. | Check certificate expiry, renewal timer and public address stability. Avoid stopping the instance during judging. |
| Medium | Public builds may expose client-side settings. | Review Vite variables, generated assets and workflow diffs. The release excludes host runtime.env and keys. A frontend bundle is public by design. |

## Run the read-only checks

From WSL at the repository root, use the current IP and SSH identity.

```bash
EC2_HOST=52.62.127.83 EC2_KEY="$HOME/.ssh/aws-learning-key.pem" bash ops/review.sh
```

This sends unauthenticated HTTP requests and checks service state, listeners, disk, certificate expiry and database/API consistency over SSH. It reports the presence of the sample donation without printing the dataset. A missing KK Foods row requires investigation if it was expected. A concurrent change may require rerunning the check. The full partition read uses DynamoDB read capacity. The script does not inspect AWS billing, IAM, bucket policies or security groups.

## Cost review in the AWS console

1. Open Billing and Cost Management → Bills. Record month-to-date charges, credits, tax and the balance. In Cost Explorer group daily costs by service and then usage type. Check all regions first, then Sydney. Account for billing data delays.
2. Check EC2 instance hours, EBS volumes and snapshots, surplus CPU credits for the Unlimited instance, public IPv4 hours and internet transfer. At USD 0.005 per hour one charged address costs USD 3.60 for 720 hours before credits and taxes. This is only the address component.
3. Review DynamoDB on-demand reads, writes and storage. Every guarded request checks the revision. Repeated refreshes increase read volume. Avoid aggressive polling and synthetic production load tests.
4. Review S3 stored artifacts, object versions and requests. Inspect unused resources across regions before deciding what to retire. Verify ownership and rollback dependencies first.
5. Check existing AWS Budgets thresholds, currency, recipient and last notification status. A budget alert does not enforce a spending cap. Keep a usage record for judging. No new alarm or backup service is provisioned here.

| Cost item | Evidence to record |
|---|---|
| EC2, credit usage and EBS | Month-to-date amount by usage type |
| VPC and data transfer | Public address hours and transfer |
| DynamoDB and S3 | Requests and storage |
| Credits, tax and net bill | Actual invoice currency, date and total |

## References

- [EC2 security group examples](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/security-group-rules-reference.html)
- [Instance metadata](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/configuring-instance-metadata-service.html)
- [GitHub Actions secure use](https://docs.github.com/en/actions/reference/security/secure-use)
- [AWS VPC pricing](https://aws.amazon.com/vpc/pricing/)
- [EC2 pricing](https://aws.amazon.com/ec2/pricing/on-demand/)
- [AWS Cost Explorer](https://docs.aws.amazon.com/cost-management/latest/userguide/ce-what-is.html)
