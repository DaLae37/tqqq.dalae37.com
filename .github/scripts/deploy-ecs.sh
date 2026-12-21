#!/usr/bin/env bash
set +x
set -euo pipefail

: "${IMAGE:?}" "${ECS_CLUSTER:?}" "${ECS_SERVICE:?}"
if [[ ! "$IMAGE" =~ ^ghcr\.io/[^@[:space:]]+@sha256:[0-9a-f]{64}$ ]]; then
  echo "Expected a GHCR manifest digest" >&2
  exit 1
fi

# AWS CLI and jq diagnostics may include ARNs, task settings or credentials.
ecs() {
  if ! aws ecs "$@" 2>/dev/null; then
    echo "ECS $1 failed" >&2
    return 1
  fi
}

json() {
  if ! jq "$@" 2>/dev/null; then
    echo "Unexpected ECS response" >&2
    return 1
  fi
}

service_args=(--cluster "$ECS_CLUSTER" --services "$ECS_SERVICE")
read_service() {
  ecs describe-services "${service_args[@]}" --output json |
    json -e 'select(.failures == [] and (.services | length) == 1) | .services[0] | select(.status == "ACTIVE")'
}

primary_id() {
  json -er --arg revision "$1" '.deployments[] | select(.status == "PRIMARY" and .taskDefinition == $revision) | .id | strings | select(length > 0)'
}

# An earlier run may have been interrupted after ECS accepted its update.
ecs wait services-stable "${service_args[@]}" >/dev/null
service="$(read_service)"
revision="$(json -er '
  select(.desiredCount > 0 and .deploymentController.type == "ECS" and (.deploymentConfiguration.strategy // "ROLLING") == "ROLLING")
  | select((.deployments | length) == 1) | .taskDefinition | strings | select(length > 0)
' <<< "$service")"
deployment_id="$(primary_id "$revision" <<< "$service")"

umask 077
work_dir="$(mktemp -d)"
trap 'rm -f "$work_dir/current.json" "$work_dir/register.json"; rmdir "$work_dir"' EXIT
ecs describe-task-definition --task-definition "$revision" --include TAGS --output json > "$work_dir/current.json"
current_image="$(json -er '
  [.taskDefinition.containerDefinitions[] | select(.name == "dashboard")]
  | if length == 1 then .[0].image else error("Expected one dashboard container") end
' "$work_dir/current.json")"

repo="${IMAGE%@*}"
if [[ "$current_image" != "$repo":* && "$current_image" != "$repo"@* && "$current_image" != "$repo" ]]; then
  echo "The dashboard container uses a different image repository" >&2
  exit 1
fi

if [[ "$current_image" != "$IMAGE" ]]; then
  json -e --arg image "$IMAGE" '
    (.tags // [] | map(select(.key | ascii_downcase | startswith("aws:") | not))) as $tags
    | .taskDefinition
    | del(.taskDefinitionArn, .revision, .status, .requiresAttributes, .compatibilities, .registeredAt, .registeredBy, .deregisteredAt)
    | (.containerDefinitions[] | select(.name == "dashboard").image) = $image
    | if ($tags | length) > 0 then .tags = $tags else . end
  ' "$work_dir/current.json" > "$work_dir/register.json"
  new_revision="$(ecs register-task-definition --cli-input-json "file://$work_dir/register.json" --output json |
    json -er '.taskDefinition.taskDefinitionArn | strings | select(length > 0)')"

  # Keep an operator's intervening service update from becoming our baseline.
  current_service="$(read_service)"
  if [[ "$(primary_id "$revision" <<< "$current_service")" != "$deployment_id" ]]; then
    echo "Service deployment changed during task registration" >&2
    exit 1
  fi
  deployment_id="$(ecs update-service --cluster "$ECS_CLUSTER" --service "$ECS_SERVICE" --task-definition "$new_revision" --output json |
    json -e '.service' | primary_id "$new_revision")"
  revision="$new_revision"
fi

echo "Waiting for ECS deployment"
deadline=$((SECONDS + 1800))
seen=false
while (( SECONDS < deadline )); do
  service="$(read_service)"
  state="$(json -r --arg id "$deployment_id" --arg revision "$revision" '
    (.deployments | map(select(.id == $id and .taskDefinition == $revision)) | first) as $target
    | if $target == null then "missing"
      elif $target.status != "PRIMARY" or $target.rolloutState == "FAILED" then "failed"
      elif $target.rolloutState == "COMPLETED" and .taskDefinition == $revision and (.deployments | length) == 1
        and .desiredCount > 0 and .runningCount == .desiredCount and .pendingCount == 0 then "complete"
      else "pending" end
  ' <<< "$service")"
  if [[ "$state" == complete ]]; then
    echo "ECS deployment completed"
    if [[ -n "${GITHUB_STEP_SUMMARY:-}" ]]; then
      {
        printf '### ECS deployment completed\n\n'
        if [[ "${VERSION:-}" =~ ^sha-[0-9a-f]{40}$ ]]; then
          printf 'GHCR version: `%s`\n\n' "$VERSION"
        fi
        printf 'Manifest digest: `%s`\n' "${IMAGE##*@}"
      } >> "$GITHUB_STEP_SUMMARY"
    fi
    exit 0
  fi
  if [[ "$state" == failed || ( "$state" == missing && "$seen" == true ) ]]; then
    echo "ECS deployment failed, rolled back or was replaced" >&2
    exit 1
  fi
  if [[ "$state" == pending ]]; then seen=true; fi
  sleep 15
done
echo "Timed out waiting for ECS deployment" >&2
exit 1
