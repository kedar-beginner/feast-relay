# FeastRelay DynamoDB demo

Memory remains the default. The EC2 probe uses disposable synthetic data in a randomly generated partition. It doesn't migrate the live in-memory state, replace files on the server or restart systemd. The staging command transfers only compiled backend files, two frontend helpers, package manifests, production dependencies and the probe, without an .env file.

## Verify from WSL at repository root

Run with Node 26 and the installed @aws-sdk/client-dynamodb and @aws-sdk/lib-dynamodb packages.

    npm run build --workspace=backend
    node --test backend/scripts/*.test.mjs
    npm test --workspace=backend
    npm run test:api --workspace=frontend

After these pass, confirm EC2_HOST and EC2_KEY, then run:

    EC2_HOST=52.62.127.83 EC2_KEY="$HOME/.ssh/aws-learning-key.pem" bash backend/scripts/probe-ec2.sh

This uses the Node executable in ~/feastrelay/current on EC2. The public service continues serving its existing demo. A temporary local-only Express server in each process exercises the same controller path as production. The probe uses the instance role to read, write and remove test rows. If it is interrupted, inspect the printed probe partition only. A failed upload may be retried. Never delete a production partition to reset a test.

## Future cutover

Only after verification, a new release containing the compiled code and production SDK dependencies can opt in by setting STORAGE_DRIVER=dynamodb, AWS_REGION=ap-southeast-2, DYNAMODB_TABLE_NAME=FeastRelay-Production and FEAST_NAMESPACE=production. These settings belong in the deployed service environment. They are deliberately absent from the default package. Stop new writes and plan a separate export/import or accept an empty synthetic demo before replacing the application. A switch back to memory does not restore prior RAM or sync any later writes. Do not run two active schedulers.

## Data layout and limits

One demo namespace uses PK FEAST#v1#<namespace>. Each entity has a separate SK such as donations#<id>, assignments#<id>, events#<id>. JSON is stored in body. A !revision row guards the atomic transaction. The seven controller entry points and scheduler serialize service calls. Each call reads the revision, refreshes a stale cache with a strongly consistent paginated query, and writes changed rows before acknowledging success. A conflict or ambiguous write returns 503 and invalidates the cache. Refresh before retrying a write. New writers must go through the coordinator. Direct database edits bypass revision checks.

Designed for small demos. One shared partition, in-process serialization and full-state comparisons cost more as records grow. DynamoDB permits 400 KB per item, 4 MB per transaction and up to 99 changed rows plus the revision. Oversize actions fail rather than partially commit. Large batches of simultaneous timeouts need bounded scheduling before scaling. This is not a multi-tenant design. The event history is capped at 10,000. Keep credentials outside the repo and use only synthetic records.
