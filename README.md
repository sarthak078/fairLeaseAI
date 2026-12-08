# Fair Lease AI - POC

A property condition comparison tool using AI. This POC version focuses on S3 image upload/retrieval.

## Project Structure

```
fairlease/
├── frontend/           # React app with Tailwind CSS
│   └── src/
│       └── components/
│           ├── LeaseComparison.js   # Image upload component
│           ├── ChatInterface.js     # Dispute chat (disabled in POC)
│           └── ComparisonResults.js # Results display
├── backend/
│   └── lambda/
│       └── lambda_function.py       # AWS Lambda handler
└── infrastructure/
    └── main.tf                      # Terraform config (POC)
```

## POC Features

- ✅ Upload before/after images to S3 via presigned URLs
- ✅ Retrieve images from S3
- ✅ List uploaded images
- ⏳ AI comparison (coming next phase)
- ⏳ Chat interface (coming next phase)

## Cost Optimization (POC)

| Resource | Config | Monthly Cost |
|----------|--------|--------------|
| Lambda | 128MB, 15s timeout | ~$0 (free tier) |
| API Gateway | HTTP API | ~$0 (free tier) |
| S3 | Standard, 7-day lifecycle | ~$0.01/GB |
| **No DynamoDB** | - | $0 |
| **No Bedrock** | - | $0 |

## Deployment

### Prerequisites
- AWS CLI configured
- Terraform >= 1.0
- Node.js >= 18

### Deploy Backend

```bash
cd infrastructure
terraform init
terraform plan
terraform apply
```

Copy the `api_endpoint` output for the frontend.

### Run Frontend Locally

```bash
cd frontend
npm install

# Set API URL (from terraform output)
export REACT_APP_API_URL=https://xxxxx.execute-api.us-east-1.amazonaws.com/prod

npm start
```

## API Endpoints (POC)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/` | Health check |
| POST | `/upload-url` | Get presigned S3 upload URL |
| POST | `/get-image` | Get image info + download URL |
| GET | `/list-images` | List all uploaded images |
| POST | `/compare` | Compare images (returns mock in POC) |

### Example: Get Upload URL

```bash
curl -X POST https://your-api/prod/upload-url \
  -H "Content-Type: application/json" \
  -d '{"filename": "kitchen.jpg", "contentType": "image/jpeg", "imageType": "before"}'
```

### Example: Upload Image

```bash
# Use the uploadUrl from previous response
curl -X PUT "presigned-url-here" \
  -H "Content-Type: image/jpeg" \
  --data-binary @kitchen.jpg
```

## Next Steps (After POC)

1. Add Amazon Bedrock integration for AI analysis
2. Add DynamoDB for storing comparison results
3. Enable chat interface
4. Add authentication
