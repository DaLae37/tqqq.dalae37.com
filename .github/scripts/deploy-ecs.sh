#!/usr/bin/env bash
set -euo pipefail

: "${IMAGE:?}" "${ECS_CLUSTER:?}" "${ECS_SERVICE:?}"
if [[ ! "$IMAGE" =~ ^ghcr\.io/[^@[:space:]]+@sha256:[0-9a-f]{64}$ ]]; then
  echo "Expected a GHCR manifest digest" >&2
  exit 1
fi

service_args=(--cluster "$ECS_CLUSTER" --services "$ECS_SERVICE")
read_service() {
  aws ecs describe-services "${service_args[@]}" --output json |
    jq -e 'select(.failures == [] and (.services | length) == 1) | .services[0] | select(.status == "ACTIVE")'
}

primary_id() {
  jq -er --arg revision "$1" '.deployments[] | select(.status == "PRIMARY" and .taskDefinition == $revision) | .id | strings | select(length > 0)'
}

# An earlier run may have been interrupted after ECS accepted its update.
aws ecs wait services-stable "${service_args[@]}"
service="$(read_service)"
revision="$(jq -er '
  select(.desiredCount > 0 and .deploymentController.type == "ECS" and (.deploymentConfiguration.strategy // "ROLLING") == "ROLLING")
  | select((.deployments | length) == 1) | .taskDefinition | strings | select(length > 0)
' <<< "$service")"
deployment_id="$(primary_id "$revision" <<< "$service")"
previous_revision="$revision"

umask 077
work_dir="$(mktemp -d)"
trap 'rm -f "$work_dir/current.json" "$work_dir/register.json"; rmdir "$work_dir"' EXIT
aws ecs describe-task-definition --task-definition "$revision" --include TAGS --output json > "$work_dir/current.json"
current_image="$(jq -er '
  [.taskDefinition.containerDefinitions[] | select(.name == "dashboard")]
  | if length == 1 then .[0].image else error("Expected one dashboard container") end
' "$work_dir/current.json")"

repo="${IMAGE%@*}"
if [[ "$current_image" != "$repo":* && "$current_image" != "$repo"@* && "$current_image" != "$repo" ]]; then
  echo "The dashboard container uses a different image repository" >&2
  exit 1
fi

if [[ "$current_image" != "$IMAGE" ]]; then
  jq -e --arg image "$IMAGE" '
    (.tags // [] | map(select(.key | ascii_downcase | startswith("aws:") | not))) as $tags
    | .taskDefinition
    | del(.taskDefinitionArn, .revision, .status, .requiresAttributes, .compatibilities, .registeredAt, .registeredBy, .deregisteredAt)
    | (.containerDefinitions[] | select(.name == "dashboard").image) = $image
    | if ($tags | length) > 0 then .tags = $tags else . end
  ' "$work_dir/current.json" > "$work_dir/register.json"
  new_revision="$(aws ecs register-task-definition --cli-input-json "file://$work_dir/register.json" --output json |
    jq -er '.taskDefinition.taskDefinitionArn | strings | select(length > 0)')"

  # Keep an operator's intervening service update from becoming our baseline.
  current_service="$(read_service)"
  if [[ "$(primary_id "$revision" <<< "$current_service")" != "$deployment_id" ]]; then
    echo "Service deployment changed during task registration" >&2
    exit 1
  fi
  deployment_id="$(aws ecs update-service --cluster "$ECS_CLUSTER" --service "$ECS_SERVICE" --task-definition "$new_revision" --output json |
    jq -e '.service' | primary_id "$new_revision")"
  revision="$new_revision"
fi

echo "Waiting for $deployment_id on task definition revision ${revision##*:}"
deadline=$((SECONDS + 1800))
seen=false
while (( SECONDS < deadline )); do
  service="$(read_service)"
  state="$(jq -r --arg id "$deployment_id" --arg revision "$revision" '
    (.deployments | map(select(.id == $id and .taskDefinition == $revision)) | first) as $target
    | if $target == null then "missing"
      elif $target.status != "PRIMARY" or $target.rolloutState == "FAILED" then "failed"
      elif $target.rolloutState == "COMPLETED" and .taskDefinition == $revision and (.deployments | length) == 1
        and .desiredCount > 0 and .runningCount == .desiredCount and .pendingCount == 0 then "complete"
      else "pending" end
  ' <<< "$service")"
  if [[ "$state" == complete ]]; then
    echo "ECS deployment completed: $deployment_id"
    if [[ -n "${GITHUB_STEP_SUMMARY:-}" ]]; then
      {
        printf '### ECS service update\n\n'
        printf '| Service | GHCR version | Task definition (before → after) |\n| --- | --- | --- |\n'
        printf '| `%s` | `%s` | `%s` → `%s` |\n\n' "$ECS_SERVICE" "$VERSION" "${previous_revision##*/}" "${revision##*/}"
        printf 'Deployed image: `%s`\n' "$IMAGE"
      } >> "$GITHUB_STEP_SUMMARY"
    fi
    exit 0
  fi
  if [[ "$state" == failed || ( "$state" == missing && "$seen" == true ) ]]; then
    echo "ECS deployment failed, rolled back or was replaced: $deployment_id" >&2
    exit 1
  fi
  if [[ "$state" == pending ]]; then seen=true; fi
  sleep 15
done
echo "Timed out waiting for ECS deployment: $deployment_id" >&2
exit 1
