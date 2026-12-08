# Fair Lease AI - Terraform Infrastructure (POC Version)
# Minimal AWS resources for S3 upload/fetch testing

terraform {
  required_version = ">= 1.0"
  
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
    archive = {
      source  = "hashicorp/archive"
      version = "~> 2.0"
    }
  }
}

provider "aws" {
  region = var.aws_region
  
  default_tags {
    tags = {
      Project     = "FairLeaseAI"
      Environment = var.environment
      ManagedBy   = "Terraform"
    }
  }
}

# Variables
variable "aws_region" {
  description = "AWS region"
  type        = string
  default     = "us-east-1"
}

variable "environment" {
  description = "Environment name"
  type        = string
  default     = "poc"
}

variable "project_name" {
  description = "Project name"
  type        = string
  default     = "fairlease-ai"
}

variable "tavily_api_key" {
  description = "Tavily API key for web search (optional - for real-time repair prices)"
  type        = string
  default     = ""
  sensitive   = true
}

# Data sources
data "aws_caller_identity" "current" {}

# ============================================
# S3 BUCKET FOR IMAGE STORAGE
# ============================================

resource "aws_s3_bucket" "images" {
  bucket        = "${var.project_name}-images-${data.aws_caller_identity.current.account_id}"
  force_destroy = true
}

resource "aws_s3_bucket_versioning" "images" {
  bucket = aws_s3_bucket.images.id
  versioning_configuration {
    status = "Disabled"
  }
}

resource "aws_s3_bucket_lifecycle_configuration" "images" {
  bucket = aws_s3_bucket.images.id
  
  # Keep "before" images permanently (move-in photos)
  # Only expire "after" images after 30 days
  rule {
    id     = "cleanup-after-images"
    status = "Enabled"
    filter {
      prefix = "after/"
    }
    expiration {
      days = 30
    }
  }
}

resource "aws_s3_bucket_cors_configuration" "images" {
  bucket = aws_s3_bucket.images.id
  
  cors_rule {
    allowed_headers = ["*"]
    allowed_methods = ["GET", "PUT", "POST", "HEAD"]
    allowed_origins = ["*"]  # POC: allow all origins
    expose_headers  = ["ETag"]
    max_age_seconds = 3600
  }
}

resource "aws_s3_bucket_public_access_block" "images" {
  bucket = aws_s3_bucket.images.id
  
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

# ============================================
# DYNAMODB TABLE FOR OWNER DATA (POC: On-demand for minimal cost)
# ============================================

resource "aws_dynamodb_table" "owners" {
  name         = "${var.project_name}-owners"
  billing_mode = "PAY_PER_REQUEST"  # On-demand: pay only for what you use
  hash_key     = "pk"
  range_key    = "sk"

  attribute {
    name = "pk"
    type = "S"
  }

  attribute {
    name = "sk"
    type = "S"
  }

  tags = {
    Name = "${var.project_name}-owners"
  }
}

# ============================================
# IAM ROLE FOR LAMBDA (S3 + DynamoDB for POC)
# ============================================

resource "aws_iam_role" "lambda_role" {
  name = "${var.project_name}-lambda-role"
  
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Action = "sts:AssumeRole"
      Effect = "Allow"
      Principal = { Service = "lambda.amazonaws.com" }
    }]
  })
}

resource "aws_iam_role_policy_attachment" "lambda_basic" {
  role       = aws_iam_role.lambda_role.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole"
}

resource "aws_iam_role_policy" "lambda_s3" {
  name = "${var.project_name}-lambda-s3-policy"
  role = aws_iam_role.lambda_role.id
  
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid    = "S3Access"
        Effect = "Allow"
        Action = [
          "s3:GetObject",
          "s3:PutObject",
          "s3:DeleteObject",
          "s3:ListBucket",
          "s3:HeadObject"
        ]
        Resource = [
          aws_s3_bucket.images.arn,
          "${aws_s3_bucket.images.arn}/*"
        ]
      },
      {
        Sid    = "DynamoDBAccess"
        Effect = "Allow"
        Action = [
          "dynamodb:GetItem",
          "dynamodb:PutItem",
          "dynamodb:UpdateItem",
          "dynamodb:DeleteItem",
          "dynamodb:Query",
          "dynamodb:Scan"
        ]
        Resource = [
          aws_dynamodb_table.owners.arn
        ]
      },
      {
        Sid    = "BedrockAccess"
        Effect = "Allow"
        Action = [
          "bedrock:InvokeModel",
          "bedrock:InvokeModelWithResponseStream"
        ]
        Resource = [
          "arn:aws:bedrock:us-east-1::foundation-model/amazon.nova-lite-v1:0",
          "arn:aws:bedrock:us-east-1::foundation-model/amazon.nova-pro-v1:0",
          "arn:aws:bedrock:us-east-1::foundation-model/amazon.*",
          "arn:aws:bedrock:us-east-1::foundation-model/*"
        ]
      }
    ]
  })
}

# ============================================
# LAMBDA FUNCTION (POC: minimal config)
# ============================================

data "archive_file" "lambda_zip" {
  type        = "zip"
  source_dir  = "${path.module}/../backend/lambda"
  output_path = "${path.module}/lambda_function.zip"
}

resource "aws_lambda_function" "api" {
  function_name    = "${var.project_name}-api"
  role             = aws_iam_role.lambda_role.arn
  handler          = "lambda_function.lambda_handler"
  runtime          = "python3.11"
  filename         = data.archive_file.lambda_zip.output_path
  source_code_hash = data.archive_file.lambda_zip.output_base64sha256
  timeout          = 60  # Increased for AI processing
  memory_size      = 256 # Increased for image processing
  
  environment {
    variables = {
      S3_BUCKET       = aws_s3_bucket.images.bucket
      DYNAMODB_TABLE  = aws_dynamodb_table.owners.name
      ENVIRONMENT     = var.environment
      TAVILY_API_KEY  = var.tavily_api_key  # For real-time web search prices
    }
  }
}

resource "aws_lambda_permission" "api_gateway" {
  statement_id  = "AllowAPIGatewayInvoke"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.api.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.api.execution_arn}/*/*"
}

# ============================================
# API GATEWAY (HTTP API - cheapest option)
# ============================================

resource "aws_apigatewayv2_api" "api" {
  name          = "${var.project_name}-api"
  protocol_type = "HTTP"
  
  cors_configuration {
    allow_origins = ["*"]
    allow_methods = ["GET", "POST", "PUT", "DELETE", "OPTIONS"]
    allow_headers = ["Content-Type", "Authorization"]
    max_age       = 3600
  }
}

resource "aws_apigatewayv2_stage" "prod" {
  api_id      = aws_apigatewayv2_api.api.id
  name        = "prod"
  auto_deploy = true
}

resource "aws_apigatewayv2_integration" "lambda" {
  api_id                 = aws_apigatewayv2_api.api.id
  integration_type       = "AWS_PROXY"
  integration_uri        = aws_lambda_function.api.invoke_arn
  payload_format_version = "2.0"
}

# Routes for POC
resource "aws_apigatewayv2_route" "upload_url" {
  api_id    = aws_apigatewayv2_api.api.id
  route_key = "POST /upload-url"
  target    = "integrations/${aws_apigatewayv2_integration.lambda.id}"
}

resource "aws_apigatewayv2_route" "get_image" {
  api_id    = aws_apigatewayv2_api.api.id
  route_key = "POST /get-image"
  target    = "integrations/${aws_apigatewayv2_integration.lambda.id}"
}

resource "aws_apigatewayv2_route" "list_images" {
  api_id    = aws_apigatewayv2_api.api.id
  route_key = "GET /list-images"
  target    = "integrations/${aws_apigatewayv2_integration.lambda.id}"
}

resource "aws_apigatewayv2_route" "list_before_images" {
  api_id    = aws_apigatewayv2_api.api.id
  route_key = "GET /list-before-images"
  target    = "integrations/${aws_apigatewayv2_integration.lambda.id}"
}

resource "aws_apigatewayv2_route" "compare" {
  api_id    = aws_apigatewayv2_api.api.id
  route_key = "POST /compare"
  target    = "integrations/${aws_apigatewayv2_integration.lambda.id}"
}

resource "aws_apigatewayv2_route" "health" {
  api_id    = aws_apigatewayv2_api.api.id
  route_key = "GET /"
  target    = "integrations/${aws_apigatewayv2_integration.lambda.id}"
}

# Owner management routes
resource "aws_apigatewayv2_route" "get_owners" {
  api_id    = aws_apigatewayv2_api.api.id
  route_key = "GET /owners"
  target    = "integrations/${aws_apigatewayv2_integration.lambda.id}"
}

resource "aws_apigatewayv2_route" "create_owner" {
  api_id    = aws_apigatewayv2_api.api.id
  route_key = "POST /owners"
  target    = "integrations/${aws_apigatewayv2_integration.lambda.id}"
}

resource "aws_apigatewayv2_route" "update_owner" {
  api_id    = aws_apigatewayv2_api.api.id
  route_key = "PUT /owners/{ownerId}"
  target    = "integrations/${aws_apigatewayv2_integration.lambda.id}"
}

resource "aws_apigatewayv2_route" "delete_owner" {
  api_id    = aws_apigatewayv2_api.api.id
  route_key = "DELETE /owners/{ownerId}"
  target    = "integrations/${aws_apigatewayv2_integration.lambda.id}"
}

resource "aws_apigatewayv2_route" "create_floor" {
  api_id    = aws_apigatewayv2_api.api.id
  route_key = "POST /owners/{ownerId}/floors"
  target    = "integrations/${aws_apigatewayv2_integration.lambda.id}"
}

resource "aws_apigatewayv2_route" "delete_floor" {
  api_id    = aws_apigatewayv2_api.api.id
  route_key = "DELETE /owners/{ownerId}/floors/{floorId}"
  target    = "integrations/${aws_apigatewayv2_integration.lambda.id}"
}

resource "aws_apigatewayv2_route" "create_room" {
  api_id    = aws_apigatewayv2_api.api.id
  route_key = "POST /owners/{ownerId}/floors/{floorId}/rooms"
  target    = "integrations/${aws_apigatewayv2_integration.lambda.id}"
}

resource "aws_apigatewayv2_route" "update_room" {
  api_id    = aws_apigatewayv2_api.api.id
  route_key = "PUT /owners/{ownerId}/floors/{floorId}/rooms/{roomId}"
  target    = "integrations/${aws_apigatewayv2_integration.lambda.id}"
}

resource "aws_apigatewayv2_route" "delete_room" {
  api_id    = aws_apigatewayv2_api.api.id
  route_key = "DELETE /owners/{ownerId}/floors/{floorId}/rooms/{roomId}"
  target    = "integrations/${aws_apigatewayv2_integration.lambda.id}"
}

resource "aws_apigatewayv2_route" "calculate_repairs" {
  api_id    = aws_apigatewayv2_api.api.id
  route_key = "POST /calculate-repairs"
  target    = "integrations/${aws_apigatewayv2_integration.lambda.id}"
}

resource "aws_apigatewayv2_route" "chat" {
  api_id    = aws_apigatewayv2_api.api.id
  route_key = "POST /chat"
  target    = "integrations/${aws_apigatewayv2_integration.lambda.id}"
}

# Reviews & Analytics routes
resource "aws_apigatewayv2_route" "get_reviews" {
  api_id    = aws_apigatewayv2_api.api.id
  route_key = "GET /reviews"
  target    = "integrations/${aws_apigatewayv2_integration.lambda.id}"
}

resource "aws_apigatewayv2_route" "create_review" {
  api_id    = aws_apigatewayv2_api.api.id
  route_key = "POST /reviews"
  target    = "integrations/${aws_apigatewayv2_integration.lambda.id}"
}

resource "aws_apigatewayv2_route" "get_review" {
  api_id    = aws_apigatewayv2_api.api.id
  route_key = "GET /reviews/{reviewId}"
  target    = "integrations/${aws_apigatewayv2_integration.lambda.id}"
}

resource "aws_apigatewayv2_route" "delete_review" {
  api_id    = aws_apigatewayv2_api.api.id
  route_key = "DELETE /reviews/{reviewId}"
  target    = "integrations/${aws_apigatewayv2_integration.lambda.id}"
}

resource "aws_apigatewayv2_route" "get_analytics" {
  api_id    = aws_apigatewayv2_api.api.id
  route_key = "GET /analytics"
  target    = "integrations/${aws_apigatewayv2_integration.lambda.id}"
}

# ============================================
# OUTPUTS
# ============================================

output "api_endpoint" {
  description = "API Gateway endpoint URL"
  value       = aws_apigatewayv2_stage.prod.invoke_url
}

output "s3_bucket_name" {
  description = "S3 bucket for image uploads"
  value       = aws_s3_bucket.images.bucket
}

output "lambda_function_name" {
  description = "Lambda function name"
  value       = aws_lambda_function.api.function_name
}
