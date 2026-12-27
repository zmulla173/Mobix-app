variable "project_id" {
  description = "Google Cloud / Firebase project ID"
  type        = string
}

variable "region" {
  description = "Primary GCP region for Cloud Run and Artifact Registry (Mumbai default for India launch)"
  type        = string
  default     = "asia-south1"
}

variable "service_name" {
  description = "Cloud Run service name"
  type        = string
  default     = "mobix-web"
}

variable "repository_id" {
  description = "Artifact Registry Docker repository ID"
  type        = string
  default     = "mobix"
}

variable "container_image" {
  description = "Fully qualified container image URI to deploy to Cloud Run"
  type        = string
}

variable "app_url" {
  description = "Public base URL for Mobix (e.g. https://mobix.in)"
  type        = string
  default     = ""
}
