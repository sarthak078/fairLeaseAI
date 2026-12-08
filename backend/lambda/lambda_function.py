"""
Fair Lease AI - Lambda Function (POC Version)
S3 upload/fetch + DynamoDB for owner management + Bedrock AI for image comparison
Images are stored as: before/{owner}/{floor}/{room}/{timestamp}_{filename}
Owners are stored in DynamoDB with hierarchical structure
"""

import json
import os
import uuid
import base64
from datetime import datetime
from decimal import Decimal
from urllib.request import urlopen, Request
from urllib.parse import urlencode, unquote
import boto3
from botocore.exceptions import ClientError

# Initialize AWS clients
s3_client = boto3.client('s3')
dynamodb = boto3.resource('dynamodb')
bedrock = boto3.client('bedrock-runtime', region_name='us-east-1')

# Environment variables
S3_BUCKET = os.environ.get('S3_BUCKET', 'fairlease-images')
DYNAMODB_TABLE = os.environ.get('DYNAMODB_TABLE', 'fairlease-ai-owners')
TAVILY_API_KEY = os.environ.get('TAVILY_API_KEY', '')  # For live Google search via Tavily

# Get DynamoDB table
table = dynamodb.Table(DYNAMODB_TABLE)

# ============================================
# TAVILY SEARCH FOR REAL-TIME REPAIR PRICES
# ============================================

def search_google_for_price(damage_type: str, location: str = '') -> dict:
    """Search the web via Tavily API for real-time repair prices."""
    if not TAVILY_API_KEY:
        return None  # Fall back to database prices
    
    try:
        # Build search query
        location_str = f" in {location}" if location else ""
        query = f"{damage_type} repair cost{location_str} 2025 average price with labor"
        
        # Tavily API request
        request_body = json.dumps({
            'api_key': TAVILY_API_KEY,
            'query': query,
            'search_depth': 'basic',
            'max_results': 5,
            'include_answer': True
        }).encode('utf-8')
        
        req = Request(
            'https://api.tavily.com/search',
            data=request_body,
            headers={
                'Content-Type': 'application/json',
                'User-Agent': 'FairLeaseAI/1.0'
            },
            method='POST'
        )
        
        with urlopen(req, timeout=8) as response:
            data = json.loads(response.read().decode('utf-8'))
        
        # Extract prices from Tavily results
        prices = extract_prices_from_tavily(data)
        
        if prices:
            prices.sort()
            return {
                'min': prices[0],
                'max': prices[-1],
                'average': round(sum(prices) / len(prices)),
                'source': 'Web Search (Tavily Live)',
                'query': query,
                'pricesFound': len(prices)
            }
        
        return None
        
    except Exception as e:
        print(f"Tavily search error: {e}")
        return None


def extract_prices_from_tavily(data: dict) -> list:
    """Extract dollar prices from Tavily search results."""
    prices = []
    price_pattern = re.compile(r'\$(\d{1,3}(?:,\d{3})*(?:\.\d{2})?)')
    
    # Check the AI-generated answer first (most reliable)
    answer = data.get('answer', '')
    if answer:
        matches = price_pattern.findall(answer)
        for match in matches:
            try:
                price = float(match.replace(',', ''))
                if 20 <= price <= 5000:
                    prices.append(price)
            except ValueError:
                pass
    
    # Check search results
    for result in data.get('results', []):
        text = f"{result.get('title', '')} {result.get('content', '')}"
        matches = price_pattern.findall(text)
        for match in matches:
            try:
                price = float(match.replace(',', ''))
                # Filter reasonable repair prices ($20 - $5000)
                if 20 <= price <= 5000:
                    prices.append(price)
            except ValueError:
                pass
    
    return prices


# ============================================
# REPAIR PRICE DATABASE (Industry Averages - Fallback)
# ============================================

REPAIR_COSTS = {
    # Glass repairs
    'glass': {'material_min': 150, 'material_max': 400, 'labor': 100},
    'shower glass': {'material_min': 200, 'material_max': 500, 'labor': 150},
    'window': {'material_min': 150, 'material_max': 350, 'labor': 100},
    'mirror': {'material_min': 100, 'material_max': 300, 'labor': 75},
    'broken glass': {'material_min': 200, 'material_max': 450, 'labor': 125},
    
    # Wall repairs
    'wall': {'material_min': 50, 'material_max': 200, 'labor': 100},
    'drywall': {'material_min': 75, 'material_max': 250, 'labor': 125},
    'hole': {'material_min': 50, 'material_max': 150, 'labor': 75},
    'crack': {'material_min': 50, 'material_max': 150, 'labor': 75},
    'scuff': {'material_min': 25, 'material_max': 75, 'labor': 50},
    
    # Floor repairs
    'carpet': {'material_min': 100, 'material_max': 400, 'labor': 150},
    'hardwood': {'material_min': 200, 'material_max': 600, 'labor': 200},
    'tile': {'material_min': 100, 'material_max': 350, 'labor': 150},
    'floor': {'material_min': 150, 'material_max': 400, 'labor': 150},
    'scratch': {'material_min': 75, 'material_max': 200, 'labor': 100},
    
    # Paint/Stains
    'paint': {'material_min': 100, 'material_max': 300, 'labor': 150},
    'stain': {'material_min': 75, 'material_max': 200, 'labor': 100},
    
    # Fixtures
    'faucet': {'material_min': 75, 'material_max': 200, 'labor': 100},
    'toilet': {'material_min': 150, 'material_max': 400, 'labor': 150},
    'sink': {'material_min': 100, 'material_max': 300, 'labor': 125},
    'cabinet': {'material_min': 100, 'material_max': 400, 'labor': 150},
    'door': {'material_min': 100, 'material_max': 350, 'labor': 125},
    'dent': {'material_min': 50, 'material_max': 150, 'labor': 75},
    
    # Default
    'default': {'material_min': 100, 'material_max': 300, 'labor': 100},
}

SEVERITY_MULTIPLIERS = {
    'Minor': 0.7,
    'Moderate': 1.0,
    'Severe': 1.5,
}


def get_repair_price(damage_type: str, severity: str = 'Moderate', location: str = '') -> dict:
    """Get estimated repair price for a damage type including labor.
    
    First tries to get real-time prices from Google via SerpAPI.
    Falls back to industry average database if SerpAPI is not configured or fails.
    """
    damage_lower = damage_type.lower()
    multiplier = SEVERITY_MULTIPLIERS.get(severity, 1.0)
    
    # Try to get real prices from Google Search
    google_prices = search_google_for_price(damage_type, location)
    
    if google_prices:
        # Apply severity multiplier to Google prices
        total_min = round(google_prices['min'] * multiplier)
        total_max = round(google_prices['max'] * multiplier)
        average = round(google_prices['average'] * multiplier)
        
        # Estimate labor as ~40% of total (industry standard)
        labor_estimate = round(average * 0.4)
        material_estimate = average - labor_estimate
        
        return {
            'damageType': damage_type,
            'severity': severity,
            'location': location,
            'materialCost': {'min': round(total_min * 0.6), 'max': round(total_max * 0.6)},
            'laborCost': labor_estimate,
            'totalCost': {'min': total_min, 'max': total_max, 'average': average},
            'source': f"Google Search - Live prices for {location or 'USA'} (Dec 2025)",
            'searchQuery': google_prices.get('query', ''),
            'pricesFound': google_prices.get('pricesFound', 0),
            'note': f"Real-time prices from {google_prices['pricesFound']} online sources. Includes estimated labor costs."
        }
    
    # Fall back to database prices
    costs = REPAIR_COSTS['default']
    for key, value in REPAIR_COSTS.items():
        if key in damage_lower or damage_lower in key:
            costs = value
            break
    
    material_min = round(costs['material_min'] * multiplier)
    material_max = round(costs['material_max'] * multiplier)
    labor_cost = round(costs['labor'] * multiplier)
    
    total_min = material_min + labor_cost
    total_max = material_max + labor_cost
    average = round((total_min + total_max) / 2)
    
    return {
        'damageType': damage_type,
        'severity': severity,
        'materialCost': {'min': material_min, 'max': material_max},
        'laborCost': labor_cost,
        'totalCost': {'min': total_min, 'max': total_max, 'average': average},
        'source': 'Industry Average Estimates (2025)',
        'note': 'Prices include parts and labor. Add SerpAPI key for real-time Google prices.'
    }


def calculate_all_repair_costs(damages: list, property_location: str = '') -> dict:
    """Calculate total repair costs for all damages."""
    repair_details = []
    total_min = 0
    total_max = 0
    has_live_prices = False
    
    for damage in damages:
        damage_type = damage.get('type', 'General damage')
        severity = damage.get('severity', 'Moderate')
        location = damage.get('location', '')
        is_new = damage.get('isNewDamage', True)
        
        # Only charge for new damages (not normal wear)
        if is_new:
            # Pass property location for Google search
            price_info = get_repair_price(damage_type, severity, property_location)
            if 'Google Search' in price_info.get('source', ''):
                has_live_prices = True
            repair_details.append({
                'damage': damage_type,
                'location': location,
                'severity': severity,
                'isNewDamage': True,
                'pricing': price_info
            })
            total_min += price_info['totalCost']['min']
            total_max += price_info['totalCost']['max']
        else:
            repair_details.append({
                'damage': damage_type,
                'location': location,
                'severity': severity,
                'isNewDamage': False,
                'pricing': None,
                'note': 'Normal wear and tear - no charge'
            })
    
    return {
        'repairs': repair_details,
        'chargeableCount': len([r for r in repair_details if r['isNewDamage']]),
        'totalEstimate': {
            'min': total_min,
            'max': total_max,
            'average': round((total_min + total_max) / 2)
        },
        'propertyLocation': property_location,
        'pricingSource': 'Google Search (Live)' if has_live_prices else 'Industry Averages',
        'timestamp': datetime.utcnow().isoformat()
    }


def calculate_deposit_refund(security_deposit: float, repair_costs: dict) -> dict:
    """Calculate security deposit refund after repairs."""
    total_repair = repair_costs['totalEstimate']['average']
    total_min = repair_costs['totalEstimate']['min']
    total_max = repair_costs['totalEstimate']['max']
    
    refund_amount = max(0, security_deposit - total_repair)
    refund_min = max(0, security_deposit - total_max)
    refund_max = max(0, security_deposit - total_min)
    
    deduction = min(security_deposit, total_repair)
    
    if refund_amount > 0:
        message = f"After deducting ${deduction:.2f} for repairs, you will receive a refund of ${refund_amount:.2f}."
    elif total_repair > security_deposit:
        additional = total_repair - security_deposit
        message = f"The repair costs (${total_repair:.2f}) exceed the security deposit (${security_deposit:.2f}). Additional amount owed: ${additional:.2f}."
    else:
        message = "The entire security deposit will be used for repairs. No refund will be issued."
    
    return {
        'securityDeposit': security_deposit,
        'totalRepairCost': total_repair,
        'totalRepairRange': {'min': total_min, 'max': total_max},
        'deduction': deduction,
        'refundAmount': refund_amount,
        'refundRange': {'min': refund_min, 'max': refund_max},
        'message': message
    }


def sanitize_path(value: str, default: str = "") -> str:
    """Sanitize path component to prevent directory traversal."""
    if not value or value.strip() == "":
        return default
    return value.replace('/', '_').replace('\\', '_').strip()[:50].lower()


def generate_presigned_upload_url(key: str, content_type: str) -> str:
    """Generate a pre-signed URL for S3 upload."""
    try:
        url = s3_client.generate_presigned_url(
            'put_object',
            Params={'Bucket': S3_BUCKET, 'Key': key, 'ContentType': content_type},
            ExpiresIn=3600
        )
        return url
    except ClientError as e:
        print(f"Error generating upload URL: {e}")
        raise


def generate_presigned_download_url(key: str) -> str:
    """Generate a pre-signed URL for S3 download/view."""
    try:
        url = s3_client.generate_presigned_url(
            'get_object',
            Params={'Bucket': S3_BUCKET, 'Key': key},
            ExpiresIn=3600
        )
        return url
    except ClientError as e:
        print(f"Error generating download URL: {e}")
        raise


def get_image_from_s3(key: str) -> dict:
    """Retrieve image metadata and generate download URL."""
    try:
        response = s3_client.head_object(Bucket=S3_BUCKET, Key=key)
        download_url = generate_presigned_download_url(key)
        filename = key.split('/')[-1] if '/' in key else key
        return {
            "key": key, "filename": filename, "downloadUrl": download_url,
            "contentType": response.get('ContentType', 'image/jpeg'),
            "size": response.get('ContentLength', 0),
            "lastModified": response.get('LastModified').isoformat() if response.get('LastModified') else None,
            "exists": True
        }
    except ClientError as e:
        if e.response['Error']['Code'] in ['404', 'NoSuchKey']:
            return {"key": key, "exists": False}
        raise


def list_images_by_prefix(prefix: str) -> list:
    """List all images with a specific prefix."""
    try:
        response = s3_client.list_objects_v2(Bucket=S3_BUCKET, Prefix=prefix, MaxKeys=100)
        images = []
        for obj in response.get('Contents', []):
            key = obj['Key']
            if key.endswith('/'):
                continue
            filename = key.split('/')[-1]
            download_url = generate_presigned_download_url(key)
            images.append({
                "key": key, "filename": filename, "downloadUrl": download_url,
                "size": obj['Size'], "lastModified": obj['LastModified'].isoformat()
            })
        images.sort(key=lambda x: x['lastModified'], reverse=True)
        return images
    except ClientError as e:
        print(f"Error listing images: {e}")
        return []


# ============================================
# AI IMAGE COMPARISON (Bedrock Amazon Nova)
# ============================================

def get_image_base64(key: str) -> tuple:
    """Download image from S3 and return as base64."""
    try:
        response = s3_client.get_object(Bucket=S3_BUCKET, Key=key)
        image_bytes = response['Body'].read()
        content_type = response.get('ContentType', 'image/jpeg')
        
        # Map content type to media type
        media_type = 'image/jpeg'
        if 'png' in content_type.lower():
            media_type = 'image/png'
        elif 'webp' in content_type.lower():
            media_type = 'image/webp'
        elif 'gif' in content_type.lower():
            media_type = 'image/gif'
            
        return base64.b64encode(image_bytes).decode('utf-8'), media_type
    except ClientError as e:
        print(f"Error getting image: {e}")
        raise


def compare_images_with_ai(before_key: str, after_key: str) -> dict:
    """Use Amazon Nova Lite to compare before/after images and detect property damage."""
    try:
        # Get both images as base64
        before_b64, before_type = get_image_base64(before_key)
        after_b64, after_type = get_image_base64(after_key)
        
        # Create the prompt for property damage analysis
        prompt = """You are a professional property inspector analyzing move-in (before) and move-out (after) photos for a rental property.

Compare these two images and identify ANY differences that could indicate damage, wear, or changes to the property condition.

Analyze and provide your response in this exact JSON format:
{
    "overallCondition": "Excellent|Good|Fair|Poor|Severe",
    "damagesDetected": <number of distinct damages found>,
    "damages": [
        {
            "type": "type of damage (e.g., Scratch, Stain, Hole, Crack, Dent, Scuff, Broken Glass, etc.)",
            "location": "where in the image/room the damage is located",
            "severity": "Minor|Moderate|Severe",
            "description": "detailed description of what is different between before and after",
            "isNewDamage": true/false (true if not visible in before image)
        }
    ],
    "summary": "A brief 2-3 sentence summary of the property condition comparison listing the key differences found",
    "beforeCondition": "Brief description of the BEFORE image condition",
    "afterCondition": "Brief description of the AFTER image condition"
}

Focus on identifying these differences:
- Wall damage (holes, scratches, stains, scuff marks)
- Floor damage (scratches, stains, dents, worn areas)
- Fixtures damage (broken, missing, or damaged items)
- Appliance condition changes
- Glass/window damage (cracks, breaks)
- General cleanliness differences
- Any structural changes or missing items

Be thorough - list ALL visible differences between the two images.
If no significant damage is found, report damagesDetected as 0.

IMPORTANT: Respond ONLY with the JSON object, no additional text. Do NOT include any cost or price estimates."""

        # Amazon Nova Lite request format (uses Converse API style)
        request_body = {
            "schemaVersion": "messages-v1",
            "messages": [
                {
                    "role": "user",
                    "content": [
                        {
                            "text": "Here is the BEFORE (move-in) image:"
                        },
                        {
                            "image": {
                                "format": before_type.split('/')[-1],
                                "source": {
                                    "bytes": before_b64
                                }
                            }
                        },
                        {
                            "text": "Here is the AFTER (move-out) image:"
                        },
                        {
                            "image": {
                                "format": after_type.split('/')[-1],
                                "source": {
                                    "bytes": after_b64
                                }
                            }
                        },
                        {
                            "text": prompt
                        }
                    ]
                }
            ],
            "inferenceConfig": {
                "maxTokens": 2000,
                "temperature": 0.1
            }
        }
        
        # Use Amazon Nova Lite - AWS's own model, no marketplace needed
        response = bedrock.invoke_model(
            modelId="amazon.nova-lite-v1:0",
            contentType="application/json",
            accept="application/json",
            body=json.dumps(request_body)
        )
        
        response_body = json.loads(response['body'].read())
        
        # Nova response format
        ai_response = response_body.get('output', {}).get('message', {}).get('content', [{}])[0].get('text', '')
        
        # Parse the JSON response
        try:
            # Clean the response - remove any markdown code blocks if present
            cleaned = ai_response.strip()
            if cleaned.startswith('```'):
                cleaned = cleaned.split('```')[1]
                if cleaned.startswith('json'):
                    cleaned = cleaned[4:]
            if cleaned.endswith('```'):
                cleaned = cleaned[:-3]
            cleaned = cleaned.strip()
            
            result = json.loads(cleaned)
            return {
                "success": True,
                "analysis": result
            }
        except json.JSONDecodeError as e:
            print(f"Failed to parse AI response: {ai_response}")
            return {
                "success": True,
                "analysis": {
                    "overallCondition": "Unknown",
                    "damagesDetected": 0,
                    "totalEstimatedCost": 0,
                    "damages": [],
                    "summary": ai_response[:500],
                    "recommendations": ["Manual review recommended"]
                }
            }
            
    except ClientError as e:
        print(f"Bedrock error: {e}")
        return {
            "success": False,
            "error": str(e),
            "analysis": {
                "overallCondition": "Error",
                "damagesDetected": 0,
                "totalEstimatedCost": 0,
                "damages": [],
                "summary": f"AI analysis failed: {str(e)}",
                "recommendations": ["Please try again or contact support"]
            }
        }


# ============================================
# OWNER MANAGEMENT FUNCTIONS (DynamoDB)
# ============================================

def get_all_owners() -> list:
    """Get all owners with their floors and rooms."""
    try:
        response = table.scan()
        owners = {}
        
        for item in response.get('Items', []):
            pk = item.get('pk', '')
            sk = item.get('sk', '')
            
            if not pk.startswith('OWNER#'):
                continue
                
            owner_id = pk.replace('OWNER#', '')
            
            if sk == 'METADATA':
                if owner_id not in owners:
                    owners[owner_id] = {
                        'id': owner_id, 'name': item.get('name', owner_id),
                        'location': item.get('location', ''),
                        'createdAt': item.get('createdAt', ''), 'floors': []
                    }
                else:
                    owners[owner_id]['name'] = item.get('name', owner_id)
                    owners[owner_id]['location'] = item.get('location', '')
                    owners[owner_id]['createdAt'] = item.get('createdAt', '')
                    
            elif sk.startswith('FLOOR#') and '#ROOM#' not in sk:
                floor_id = sk.replace('FLOOR#', '')
                if owner_id not in owners:
                    owners[owner_id] = {'id': owner_id, 'name': owner_id, 'location': '', 'floors': [], 'createdAt': ''}
                floor_exists = any(f['id'] == floor_id for f in owners[owner_id]['floors'])
                if not floor_exists:
                    owners[owner_id]['floors'].append({
                        'id': floor_id, 'name': item.get('floorName', floor_id), 'rooms': []
                    })
                    
            elif '#ROOM#' in sk:
                parts = sk.split('#ROOM#')
                floor_id = parts[0].replace('FLOOR#', '')
                room_id = parts[1]
                
                if owner_id not in owners:
                    owners[owner_id] = {'id': owner_id, 'name': owner_id, 'location': '', 'floors': [], 'createdAt': ''}
                
                # Find or create floor
                floor = None
                for f in owners[owner_id]['floors']:
                    if f['id'] == floor_id:
                        floor = f
                        break
                if not floor:
                    floor = {'id': floor_id, 'name': floor_id, 'rooms': []}
                    owners[owner_id]['floors'].append(floor)
                
                room_exists = any(r['id'] == room_id for r in floor['rooms'])
                if not room_exists:
                    # Get tenant details
                    tenant_name = item.get('tenantName', '')
                    security_deposit = item.get('securityDeposit', 0)
                    if isinstance(security_deposit, Decimal):
                        security_deposit = float(security_deposit)
                    
                    floor['rooms'].append({
                        'id': room_id, 
                        'name': item.get('roomName', room_id),
                        'tenantName': tenant_name,
                        'securityDeposit': security_deposit
                    })
        
        return list(owners.values())
    except ClientError as e:
        print(f"Error getting owners: {e}")
        return []


def create_owner(name: str, location: str = '') -> dict:
    """Create a new owner with optional location for price lookups."""
    try:
        owner_id = str(uuid.uuid4())[:8]
        timestamp = datetime.utcnow().isoformat()
        table.put_item(Item={
            'pk': f'OWNER#{owner_id}', 'sk': 'METADATA',
            'name': name, 'location': location, 'createdAt': timestamp
        })
        return {'id': owner_id, 'name': name, 'location': location, 'createdAt': timestamp, 'floors': []}
    except ClientError as e:
        print(f"Error creating owner: {e}")
        raise


def update_owner(owner_id: str, name: str = None, location: str = None) -> dict:
    """Update an owner's name and/or location."""
    try:
        update_expr = "SET updatedAt = :ua"
        expr_values = {':ua': datetime.utcnow().isoformat()}
        
        if name is not None:
            update_expr += ", #n = :name"
            expr_values[':name'] = name
        
        if location is not None:
            update_expr += ", #loc = :loc"
            expr_values[':loc'] = location
        
        expr_names = {}
        if name is not None:
            expr_names['#n'] = 'name'
        if location is not None:
            expr_names['#loc'] = 'location'
        
        update_params = {
            'Key': {'pk': f'OWNER#{owner_id}', 'sk': 'METADATA'},
            'UpdateExpression': update_expr,
            'ExpressionAttributeValues': expr_values,
            'ReturnValues': 'ALL_NEW'
        }
        if expr_names:
            update_params['ExpressionAttributeNames'] = expr_names
        
        response = table.update_item(**update_params)
        item = response.get('Attributes', {})
        return {
            'id': owner_id,
            'name': item.get('name', ''),
            'location': item.get('location', ''),
            'success': True
        }
    except ClientError as e:
        print(f"Error updating owner: {e}")
        raise


def delete_owner(owner_id: str) -> bool:
    """Delete an owner and all their floors/rooms."""
    try:
        response = table.query(
            KeyConditionExpression='pk = :pk',
            ExpressionAttributeValues={':pk': f'OWNER#{owner_id}'}
        )
        with table.batch_writer() as batch:
            for item in response.get('Items', []):
                batch.delete_item(Key={'pk': item['pk'], 'sk': item['sk']})
        return True
    except ClientError as e:
        print(f"Error deleting owner: {e}")
        return False


def add_floor(owner_id: str, floor_name: str) -> dict:
    """Add a floor to an owner."""
    try:
        floor_id = str(uuid.uuid4())[:8]
        table.put_item(Item={
            'pk': f'OWNER#{owner_id}', 'sk': f'FLOOR#{floor_id}',
            'floorName': floor_name, 'createdAt': datetime.utcnow().isoformat()
        })
        return {'id': floor_id, 'name': floor_name, 'rooms': []}
    except ClientError as e:
        print(f"Error adding floor: {e}")
        raise


def delete_floor(owner_id: str, floor_id: str) -> bool:
    """Delete a floor and all its rooms."""
    try:
        response = table.query(
            KeyConditionExpression='pk = :pk AND begins_with(sk, :sk)',
            ExpressionAttributeValues={':pk': f'OWNER#{owner_id}', ':sk': f'FLOOR#{floor_id}'}
        )
        with table.batch_writer() as batch:
            for item in response.get('Items', []):
                batch.delete_item(Key={'pk': item['pk'], 'sk': item['sk']})
        return True
    except ClientError as e:
        print(f"Error deleting floor: {e}")
        return False


def add_room(owner_id: str, floor_id: str, room_name: str, tenant_name: str = None, security_deposit: float = None) -> dict:
    """Add a room to a floor."""
    try:
        room_id = str(uuid.uuid4())[:8]
        item = {
            'pk': f'OWNER#{owner_id}', 'sk': f'FLOOR#{floor_id}#ROOM#{room_id}',
            'roomName': room_name, 'createdAt': datetime.utcnow().isoformat(),
            'tenantName': tenant_name or '',
            'securityDeposit': Decimal(str(security_deposit)) if security_deposit else Decimal('0')
        }
        table.put_item(Item=item)
        return {
            'id': room_id, 
            'name': room_name, 
            'tenantName': tenant_name or '', 
            'securityDeposit': float(security_deposit) if security_deposit else 0
        }
    except ClientError as e:
        print(f"Error adding room: {e}")
        raise


def update_room(owner_id: str, floor_id: str, room_id: str, tenant_name: str = None, security_deposit: float = None) -> dict:
    """Update room tenant details."""
    try:
        update_expr = "SET updatedAt = :ua"
        expr_values = {':ua': datetime.utcnow().isoformat()}
        
        if tenant_name is not None:
            update_expr += ", tenantName = :tn"
            expr_values[':tn'] = tenant_name
        
        if security_deposit is not None:
            update_expr += ", securityDeposit = :sd"
            expr_values[':sd'] = Decimal(str(security_deposit))
        
        table.update_item(
            Key={'pk': f'OWNER#{owner_id}', 'sk': f'FLOOR#{floor_id}#ROOM#{room_id}'},
            UpdateExpression=update_expr,
            ExpressionAttributeValues=expr_values
        )
        return {'success': True, 'tenantName': tenant_name, 'securityDeposit': float(security_deposit) if security_deposit else 0}
    except ClientError as e:
        print(f"Error updating room: {e}")
        raise


def delete_room(owner_id: str, floor_id: str, room_id: str) -> bool:
    """Delete a room."""
    try:
        table.delete_item(Key={
            'pk': f'OWNER#{owner_id}', 'sk': f'FLOOR#{floor_id}#ROOM#{room_id}'
        })
        return True
    except ClientError as e:
        print(f"Error deleting room: {e}")
        return False


# ============================================
# REVIEWS & ANALYTICS FUNCTIONS
# ============================================

def create_review(review_data: dict) -> dict:
    """Create a new review for an owner or tenant."""
    try:
        review_id = str(uuid.uuid4())[:8]
        timestamp = datetime.utcnow().isoformat()
        
        # Build review item
        item = {
            'pk': 'REVIEW',
            'sk': f'REVIEW#{review_id}',
            'reviewId': review_id,
            'reviewType': review_data.get('reviewType', 'owner'),  # 'owner' or 'tenant'
            'ownerId': review_data.get('ownerId', ''),
            'name': review_data.get('name', ''),
            'propertyName': review_data.get('propertyName', ''),
            'propertyLocation': review_data.get('propertyLocation', ''),
            'overallRating': int(review_data.get('overallRating', 0)),
            'communicationRating': int(review_data.get('communicationRating', 0)),
            'comment': review_data.get('comment', ''),
            'createdAt': timestamp
        }
        
        # Owner-specific fields
        if review_data.get('reviewType') == 'owner':
            if review_data.get('responseTimeHours') is not None:
                item['responseTimeHours'] = int(review_data.get('responseTimeHours'))
            item['issuesReported'] = int(review_data.get('issuesReported', 0))
            item['issuesResolved'] = int(review_data.get('issuesResolved', 0))
        
        # Tenant-specific fields
        if review_data.get('reviewType') == 'tenant':
            item['behaviorRating'] = int(review_data.get('behaviorRating', 0))
            item['cleanlinessRating'] = int(review_data.get('cleanlinessRating', 0))
            item['paymentRating'] = int(review_data.get('paymentRating', 0))
        
        table.put_item(Item=item)
        return item
    except ClientError as e:
        print(f"Error creating review: {e}")
        raise


def get_all_reviews(review_type: str = None) -> list:
    """Get all reviews, optionally filtered by type."""
    try:
        response = table.query(
            KeyConditionExpression='pk = :pk',
            ExpressionAttributeValues={':pk': 'REVIEW'}
        )
        
        reviews = []
        for item in response.get('Items', []):
            review = {
                'reviewId': item.get('reviewId'),
                'reviewType': item.get('reviewType'),
                'ownerId': item.get('ownerId'),
                'name': item.get('name'),
                'propertyName': item.get('propertyName'),
                'propertyLocation': item.get('propertyLocation', ''),
                'overallRating': int(item.get('overallRating', 0)),
                'communicationRating': int(item.get('communicationRating', 0)),
                'comment': item.get('comment', ''),
                'createdAt': item.get('createdAt')
            }
            
            # Add type-specific fields
            if item.get('reviewType') == 'owner':
                review['responseTimeHours'] = int(item.get('responseTimeHours', 0)) if item.get('responseTimeHours') else None
                review['issuesReported'] = int(item.get('issuesReported', 0))
                review['issuesResolved'] = int(item.get('issuesResolved', 0))
            elif item.get('reviewType') == 'tenant':
                review['behaviorRating'] = int(item.get('behaviorRating', 0))
                review['cleanlinessRating'] = int(item.get('cleanlinessRating', 0))
                review['paymentRating'] = int(item.get('paymentRating', 0))
            
            # Filter by type if specified
            if review_type is None or item.get('reviewType') == review_type:
                reviews.append(review)
        
        # Sort by date (newest first)
        reviews.sort(key=lambda x: x.get('createdAt', ''), reverse=True)
        return reviews
    except ClientError as e:
        print(f"Error getting reviews: {e}")
        return []


def get_review_by_id(review_id: str) -> dict:
    """Get a single review by ID."""
    try:
        response = table.get_item(Key={'pk': 'REVIEW', 'sk': f'REVIEW#{review_id}'})
        return response.get('Item', {})
    except ClientError as e:
        print(f"Error getting review: {e}")
        return {}


def delete_review(review_id: str) -> bool:
    """Delete a review."""
    try:
        table.delete_item(Key={'pk': 'REVIEW', 'sk': f'REVIEW#{review_id}'})
        return True
    except ClientError as e:
        print(f"Error deleting review: {e}")
        return False


def get_analytics() -> dict:
    """Calculate analytics from all reviews."""
    try:
        reviews = get_all_reviews()
        
        owner_reviews = [r for r in reviews if r.get('reviewType') == 'owner']
        tenant_reviews = [r for r in reviews if r.get('reviewType') == 'tenant']
        
        # Owner analytics
        owner_analytics = {
            'totalReviews': len(owner_reviews),
            'avgRating': round(sum(r['overallRating'] for r in owner_reviews) / len(owner_reviews), 1) if owner_reviews else 0,
            'avgCommunication': round(sum(r.get('communicationRating', 0) for r in owner_reviews) / len(owner_reviews), 1) if owner_reviews else 0,
            'avgResponseTime': 0,
            'totalIssuesReported': sum(r.get('issuesReported', 0) for r in owner_reviews),
            'totalIssuesResolved': sum(r.get('issuesResolved', 0) for r in owner_reviews),
            'resolutionRate': 0
        }
        
        # Calculate avg response time (only for reviews with response time)
        response_times = [r.get('responseTimeHours') for r in owner_reviews if r.get('responseTimeHours')]
        if response_times:
            owner_analytics['avgResponseTime'] = round(sum(response_times) / len(response_times), 1)
        
        if owner_analytics['totalIssuesReported'] > 0:
            owner_analytics['resolutionRate'] = round(
                (owner_analytics['totalIssuesResolved'] / owner_analytics['totalIssuesReported']) * 100, 1
            )
        
        # Tenant analytics
        tenant_analytics = {
            'totalReviews': len(tenant_reviews),
            'avgRating': round(sum(r['overallRating'] for r in tenant_reviews) / len(tenant_reviews), 1) if tenant_reviews else 0,
            'avgBehavior': round(sum(r.get('behaviorRating', 0) for r in tenant_reviews) / len(tenant_reviews), 1) if tenant_reviews else 0,
            'avgCleanliness': round(sum(r.get('cleanlinessRating', 0) for r in tenant_reviews) / len(tenant_reviews), 1) if tenant_reviews else 0,
            'avgPayment': round(sum(r.get('paymentRating', 0) for r in tenant_reviews) / len(tenant_reviews), 1) if tenant_reviews else 0,
            'avgCommunication': round(sum(r.get('communicationRating', 0) for r in tenant_reviews) / len(tenant_reviews), 1) if tenant_reviews else 0
        }
        
        # Rating distribution
        rating_distribution = {1: 0, 2: 0, 3: 0, 4: 0, 5: 0}
        for r in reviews:
            rating = r.get('overallRating', 0)
            if rating in rating_distribution:
                rating_distribution[rating] += 1
        
        return {
            'totalReviews': len(reviews),
            'ownerAnalytics': owner_analytics,
            'tenantAnalytics': tenant_analytics,
            'ratingDistribution': rating_distribution,
            'calculatedAt': datetime.utcnow().isoformat()
        }
    except Exception as e:
        print(f"Error calculating analytics: {e}")
        return {}


def lambda_handler(event, context):
    """Main Lambda handler."""
    http_method = event.get('httpMethod', event.get('requestContext', {}).get('http', {}).get('method', 'GET'))
    path = event.get('path', event.get('rawPath', ''))
    query_params = event.get('queryStringParameters') or {}
    
    headers = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type,Authorization',
        'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
        'Content-Type': 'application/json'
    }
    
    if http_method == 'OPTIONS':
        return {'statusCode': 200, 'headers': headers, 'body': ''}
    
    try:
        body = json.loads(event.get('body', '{}')) if event.get('body') else {}
        
        # ============================================
        # OWNER MANAGEMENT ENDPOINTS
        # ============================================
        
        # GET /owners - List all owners
        if path.endswith('/owners') and http_method == 'GET':
            owners = get_all_owners()
            return {'statusCode': 200, 'headers': headers, 'body': json.dumps({'owners': owners, 'count': len(owners)})}
        
        # POST /owners - Create owner
        elif path.endswith('/owners') and http_method == 'POST':
            name = body.get('name')
            location = body.get('location', '')
            if not name:
                return {'statusCode': 400, 'headers': headers, 'body': json.dumps({'message': 'name required'})}
            owner = create_owner(name, location)
            return {'statusCode': 201, 'headers': headers, 'body': json.dumps(owner)}
        
        # PUT /owners/{id} - Update owner
        elif '/owners/' in path and http_method == 'PUT' and '/floors/' not in path:
            owner_id = path.split('/owners/')[1].split('/')[0]
            name = body.get('name')
            location = body.get('location')
            result = update_owner(owner_id, name, location)
            return {'statusCode': 200, 'headers': headers, 'body': json.dumps(result)}
        
        # DELETE /owners/{id}
        elif '/owners/' in path and http_method == 'DELETE' and '/floors/' not in path:
            owner_id = path.split('/owners/')[1].split('/')[0]
            success = delete_owner(owner_id)
            return {'statusCode': 200 if success else 500, 'headers': headers, 'body': json.dumps({'success': success})}
        
        # POST /owners/{id}/floors - Add floor
        elif '/floors' in path and http_method == 'POST' and '/rooms' not in path:
            owner_id = path.split('/owners/')[1].split('/')[0]
            floor_name = body.get('name')
            if not floor_name:
                return {'statusCode': 400, 'headers': headers, 'body': json.dumps({'message': 'name required'})}
            floor = add_floor(owner_id, floor_name)
            return {'statusCode': 201, 'headers': headers, 'body': json.dumps(floor)}
        
        # DELETE /owners/{ownerId}/floors/{floorId}
        elif '/floors/' in path and http_method == 'DELETE' and '/rooms/' not in path:
            parts = path.split('/')
            owner_id = parts[parts.index('owners') + 1]
            floor_id = parts[parts.index('floors') + 1]
            success = delete_floor(owner_id, floor_id)
            return {'statusCode': 200 if success else 500, 'headers': headers, 'body': json.dumps({'success': success})}
        
        # POST /owners/{id}/floors/{floorId}/rooms - Add room
        elif '/rooms' in path and http_method == 'POST':
            parts = path.split('/')
            owner_id = parts[parts.index('owners') + 1]
            floor_id = parts[parts.index('floors') + 1]
            room_name = body.get('name')
            tenant_name = body.get('tenantName', '')
            security_deposit = body.get('securityDeposit', 0)
            if not room_name:
                return {'statusCode': 400, 'headers': headers, 'body': json.dumps({'message': 'name required'})}
            room = add_room(owner_id, floor_id, room_name, tenant_name, security_deposit)
            return {'statusCode': 201, 'headers': headers, 'body': json.dumps(room)}
        
        # PUT /owners/{ownerId}/floors/{floorId}/rooms/{roomId} - Update room tenant details
        elif '/rooms/' in path and http_method == 'PUT':
            parts = path.split('/')
            owner_id = parts[parts.index('owners') + 1]
            floor_id = parts[parts.index('floors') + 1]
            room_id = parts[parts.index('rooms') + 1]
            tenant_name = body.get('tenantName')
            security_deposit = body.get('securityDeposit')
            result = update_room(owner_id, floor_id, room_id, tenant_name, security_deposit)
            return {'statusCode': 200, 'headers': headers, 'body': json.dumps(result)}
        
        # DELETE /owners/{ownerId}/floors/{floorId}/rooms/{roomId}
        elif '/rooms/' in path and http_method == 'DELETE':
            parts = path.split('/')
            owner_id = parts[parts.index('owners') + 1]
            floor_id = parts[parts.index('floors') + 1]
            room_id = parts[parts.index('rooms') + 1]
            success = delete_room(owner_id, floor_id, room_id)
            return {'statusCode': 200 if success else 500, 'headers': headers, 'body': json.dumps({'success': success})}
        
        # ============================================
        # REVIEWS & ANALYTICS ENDPOINTS
        # ============================================
        
        # GET /reviews - List all reviews
        elif path.endswith('/reviews') and http_method == 'GET':
            review_type = query_params.get('type')  # 'owner' or 'tenant' or None for all
            reviews = get_all_reviews(review_type)
            return {'statusCode': 200, 'headers': headers, 'body': json.dumps({
                'reviews': reviews,
                'count': len(reviews)
            })}
        
        # POST /reviews - Create review
        elif path.endswith('/reviews') and http_method == 'POST':
            if not body.get('name') or not body.get('overallRating'):
                return {'statusCode': 400, 'headers': headers, 'body': json.dumps({
                    'message': 'name and overallRating required'
                })}
            review = create_review(body)
            return {'statusCode': 201, 'headers': headers, 'body': json.dumps(review)}
        
        # GET /reviews/{reviewId} - Get single review
        elif '/reviews/' in path and http_method == 'GET' and '/analytics' not in path:
            review_id = path.split('/reviews/')[1].split('/')[0]
            review = get_review_by_id(review_id)
            if review:
                return {'statusCode': 200, 'headers': headers, 'body': json.dumps(review)}
            return {'statusCode': 404, 'headers': headers, 'body': json.dumps({'message': 'Review not found'})}
        
        # DELETE /reviews/{reviewId} - Delete review
        elif '/reviews/' in path and http_method == 'DELETE':
            review_id = path.split('/reviews/')[1].split('/')[0]
            success = delete_review(review_id)
            return {'statusCode': 200 if success else 500, 'headers': headers, 'body': json.dumps({'success': success})}
        
        # GET /analytics - Get aggregated analytics
        elif path.endswith('/analytics') and http_method == 'GET':
            analytics = get_analytics()
            return {'statusCode': 200, 'headers': headers, 'body': json.dumps(analytics)}
        
        # ============================================
        # IMAGE UPLOAD ENDPOINTS
        # ============================================
        
        # POST /upload-url
        elif path.endswith('/upload-url') and http_method == 'POST':
            filename = body.get('filename', 'image.jpg')
            content_type = body.get('contentType', 'image/jpeg')
            image_type = body.get('imageType', 'before')
            owner = sanitize_path(body.get('owner', ''), 'default')
            floor = sanitize_path(body.get('floor', ''), 'floor1')
            room = sanitize_path(body.get('room', ''), 'room1')
            
            timestamp = datetime.utcnow().strftime('%Y%m%d_%H%M%S')
            unique_id = uuid.uuid4().hex[:8]
            key = f"{image_type}/{owner}/{floor}/{room}/{timestamp}_{unique_id}_{filename}"
            
            upload_url = generate_presigned_upload_url(key, content_type)
            download_url = generate_presigned_download_url(key)
            
            return {'statusCode': 200, 'headers': headers, 'body': json.dumps({
                'uploadUrl': upload_url, 'downloadUrl': download_url, 'key': key,
                'imageType': image_type, 'owner': owner, 'floor': floor, 'room': room
            })}
        
        # GET /list-before-images
        elif path.endswith('/list-before-images') and http_method == 'GET':
            owner = query_params.get('owner', '').strip().lower().replace('/', '_').replace('\\', '_')[:50]
            floor = query_params.get('floor', '').strip().lower().replace('/', '_').replace('\\', '_')[:50]
            room = query_params.get('room', '').strip().lower().replace('/', '_').replace('\\', '_')[:50]
            
            if owner and floor and room:
                prefix = f"before/{owner}/{floor}/{room}/"
            elif owner and floor:
                prefix = f"before/{owner}/{floor}/"
            elif owner:
                prefix = f"before/{owner}/"
            else:
                return {'statusCode': 200, 'headers': headers, 'body': json.dumps({
                    'images': [], 'count': 0,
                    'filter': {'owner': 'none', 'floor': 'none', 'room': 'none'},
                    'message': 'Please select a property'
                })}
            
            images = list_images_by_prefix(prefix)
            return {'statusCode': 200, 'headers': headers, 'body': json.dumps({
                'images': images, 'count': len(images),
                'filter': {'owner': owner or 'all', 'floor': floor or 'all', 'room': room or 'all'}
            })}
        
        # POST /get-image
        elif path.endswith('/get-image') and http_method == 'POST':
            key = body.get('key')
            if not key:
                return {'statusCode': 400, 'headers': headers, 'body': json.dumps({'message': 'key required'})}
            image_info = get_image_from_s3(key)
            return {'statusCode': 200 if image_info.get('exists') else 404, 'headers': headers, 'body': json.dumps(image_info)}
        
        # GET /list-images
        elif path.endswith('/list-images') and http_method == 'GET':
            before_images = list_images_by_prefix('before/')
            after_images = list_images_by_prefix('after/')
            return {'statusCode': 200, 'headers': headers, 'body': json.dumps({
                'before': before_images, 'after': after_images, 'totalCount': len(before_images) + len(after_images)
            })}
        
        # POST /compare
        elif path.endswith('/compare') and http_method == 'POST':
            before_key = body.get('beforeImageKey')
            after_key = body.get('afterImageKey')
            if not before_key or not after_key:
                return {'statusCode': 400, 'headers': headers, 'body': json.dumps({'message': 'Both keys required'})}
            
            before_info = get_image_from_s3(before_key)
            after_info = get_image_from_s3(after_key)
            
            if not before_info.get('exists'):
                return {'statusCode': 404, 'headers': headers, 'body': json.dumps({'message': 'Before image not found'})}
            if not after_info.get('exists'):
                return {'statusCode': 404, 'headers': headers, 'body': json.dumps({'message': 'After image not found'})}
            
            # Use AI to compare images
            ai_result = compare_images_with_ai(before_key, after_key)
            
            return {'statusCode': 200, 'headers': headers, 'body': json.dumps({
                'status': 'success',
                'beforeImage': before_info,
                'afterImage': after_info,
                'comparison': ai_result.get('analysis', {}),
                'aiSuccess': ai_result.get('success', False)
            })}
        
        # Health check
        elif path.endswith('/health') or path == '/':
            return {'statusCode': 200, 'headers': headers, 'body': json.dumps({
                'status': 'healthy', 'service': 'Fair Lease AI API', 'version': 'POC-1.0',
                'features': {
                    'tavily': bool(TAVILY_API_KEY),
                    'livePricing': bool(TAVILY_API_KEY)
                }
            })}
        
        # POST /calculate-repairs - Calculate repair costs and deposit refund
        elif path.endswith('/calculate-repairs') and http_method == 'POST':
            damages = body.get('damages', [])
            security_deposit = float(body.get('securityDeposit', 0))
            property_location = body.get('location', '')
            
            if not damages:
                return {'statusCode': 400, 'headers': headers, 'body': json.dumps({'message': 'damages array required'})}
            
            # Calculate repair costs (with Tavily search if API key is set)
            repair_costs = calculate_all_repair_costs(damages, property_location)
            
            # Calculate deposit refund
            deposit_info = calculate_deposit_refund(security_deposit, repair_costs) if security_deposit > 0 else None
            
            return {'statusCode': 200, 'headers': headers, 'body': json.dumps({
                'repairCosts': repair_costs,
                'depositCalculation': deposit_info,
                'location': property_location,
                'tavilyEnabled': bool(TAVILY_API_KEY),
                'timestamp': datetime.utcnow().isoformat()
            })}
        
        # POST /chat - Chat with AI about damages and costs
        elif path.endswith('/chat') and http_method == 'POST':
            user_message = body.get('message', '')
            comparison_result = body.get('comparisonResult', {})
            security_deposit = float(body.get('securityDeposit', 0))
            tenant_name = body.get('tenantName', '')
            room_name = body.get('roomName', '')
            property_location = body.get('propertyLocation', body.get('location', ''))
            conversation_history = body.get('conversationHistory', [])
            
            if not user_message:
                return {'statusCode': 400, 'headers': headers, 'body': json.dumps({'message': 'message required'})}
            
            # Build context about the comparison
            damages = comparison_result.get('damages', [])
            damage_count = len(damages)
            
            # Calculate repair costs if there are damages (with Google search if available)
            repair_info = ""
            deposit_info = ""
            repair_costs = None
            if damages:
                repair_costs = calculate_all_repair_costs(damages, property_location)
                total_repair = repair_costs['totalEstimate']['average']
                
                repair_info = f"\n\nREPAIR COST ESTIMATES ({repair_costs.get('pricingSource', 'Industry Averages')}):\n"
                for repair in repair_costs['repairs']:
                    if repair['isNewDamage'] and repair.get('pricing'):
                        pricing = repair['pricing']
                        source_note = f" [{pricing.get('source', '')}]" if 'Google' in pricing.get('source', '') else ''
                        repair_info += f"- {repair['damage']} ({repair['severity']}): ${pricing['totalCost']['average']} (labor: ${pricing['laborCost']}){source_note}\n"
                    elif not repair['isNewDamage']:
                        repair_info += f"- {repair['damage']}: Normal wear - No charge\n"
                
                repair_info += f"\nTOTAL ESTIMATED REPAIR COST: ${repair_costs['totalEstimate']['min']} - ${repair_costs['totalEstimate']['max']} (avg: ${repair_costs['totalEstimate']['average']})"
                repair_info += f"\nPricing Source: {repair_costs.get('pricingSource', 'Industry Averages')}"
                
                if security_deposit > 0:
                    refund_calc = calculate_deposit_refund(security_deposit, repair_costs)
                    deposit_info = f"\n\nDEPOSIT CALCULATION:\n- Security Deposit: ${security_deposit:.2f}\n- Total Repairs: ${total_repair:.2f}\n- Refund Amount: ${refund_calc['refundAmount']:.2f}\n{refund_calc['message']}"
            
            pricing_source = repair_costs.get('pricingSource', 'Industry Averages') if repair_costs else 'N/A'
            context = f"""You are a helpful property inspection assistant for Fair Lease AI.

PROPERTY CONTEXT:
- Room: {room_name or 'Not specified'}
- Tenant: {tenant_name or 'Not specified'}
- Location: {property_location or 'Not specified'}
- Security Deposit: ${security_deposit:.2f}
- Damages Found: {damage_count}
- Overall Condition: {comparison_result.get('overallCondition', 'Unknown')}
- Pricing Source: {pricing_source}

DAMAGE DETAILS:
{json.dumps(damages, indent=2) if damages else 'No damages detected'}
{repair_info}
{deposit_info}

SUMMARY: {comparison_result.get('summary', 'No summary available')}

Based on this context, help the user understand:
1. What damages were found and their severity
2. The estimated repair costs (parts + labor) - mention if prices are from Google Search (live) or industry averages
3. How much of their security deposit will be refunded after repairs
4. What constitutes normal wear vs. chargeable damage

Be friendly, professional, and accurate. Use the repair cost data provided to give specific dollar amounts.
If the user disputes a finding, explain the criteria used and be understanding."""

            # Build message for AI
            chat_prompt = f"{context}\n\nUser question: {user_message}\n\nProvide a helpful, concise response:"
            
            try:
                request_body = {
                    "schemaVersion": "messages-v1",
                    "messages": [
                        {
                            "role": "user",
                            "content": [{"text": chat_prompt}]
                        }
                    ],
                    "inferenceConfig": {
                        "maxTokens": 1000,
                        "temperature": 0.7
                    }
                }
                
                response = bedrock.invoke_model(
                    modelId="amazon.nova-lite-v1:0",
                    contentType="application/json",
                    accept="application/json",
                    body=json.dumps(request_body)
                )
                
                response_body = json.loads(response['body'].read())
                ai_response = response_body.get('output', {}).get('message', {}).get('content', [{}])[0].get('text', 'I apologize, I could not generate a response.')
                
                return {'statusCode': 200, 'headers': headers, 'body': json.dumps({
                    'response': ai_response,
                    'repairCosts': calculate_all_repair_costs(damages) if damages else None,
                    'depositRefund': calculate_deposit_refund(security_deposit, calculate_all_repair_costs(damages)) if damages and security_deposit > 0 else None
                })}
                
            except Exception as e:
                print(f"Chat error: {e}")
                return {'statusCode': 500, 'headers': headers, 'body': json.dumps({
                    'response': f"I'm having trouble responding right now. Error: {str(e)}",
                    'error': str(e)
                })}
        
        else:
            return {'statusCode': 404, 'headers': headers, 'body': json.dumps({'message': f'Route not found: {http_method} {path}'})}
            
    except Exception as e:
        print(f"Error: {str(e)}")
        return {'statusCode': 500, 'headers': headers, 'body': json.dumps({'message': f'Internal error: {str(e)}'})}
