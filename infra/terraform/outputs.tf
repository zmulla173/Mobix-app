output "cloud_run_url" {
  description = "Deployed Cloud Run service URL"
  value       = google_cloud_run_v2_service.web.uri
}

output "artifact_registry_url" {
  description = "Docker image repository path"
  value       = "${var.region}-docker.pkg.dev/${var.project_id}/${google_artifact_registry_repository.mobix.repository_id}"
}

output "runtime_service_account" {
  description = "Least-privilege Cloud Run service account email"
  value       = google_service_account.runtime.email
}
