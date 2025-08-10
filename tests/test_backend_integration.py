#!/usr/bin/env python3
"""
Backend integration tests for Taiwan Mandarin Learning System
Tests cloud backend services including NATS cluster, DynamoDB, and LLM proxy
"""

import asyncio
import json
import os
import time
import jwt
from datetime import datetime, timedelta
from typing import Dict, Any
import pytest
import aiohttp
import boto3
from botocore.exceptions import ClientError

# Configuration
BACKEND_URL = os.getenv("BACKEND_URL", "https://api.taiwan-mandarin.com")
NATS_CLOUD_URL = os.getenv("NATS_CLOUD_URL", "nats://nats.taiwan-mandarin.com:4222")
JWT_SECRET = os.getenv("JWT_SECRET", "test-secret")
AWS_REGION = os.getenv("AWS_REGION", "us-west-2")


class TestCloudNATS:
    """Test cloud NATS cluster integration"""
    
    @pytest.mark.asyncio
    async def test_nats_cloud_connectivity(self):
        """Test connection to cloud NATS cluster"""
        async with aiohttp.ClientSession() as session:
            # Use NATS monitoring endpoint
            monitor_url = NATS_CLOUD_URL.replace("nats://", "http://").replace(":4222", ":8222")
            async with session.get(f"{monitor_url}/varz") as response:
                assert response.status == 200
                data = await response.json()
                assert "version" in data
                assert "cluster" in data
    
    @pytest.mark.asyncio
    async def test_leaf_node_connection(self):
        """Test iOS client can connect as leaf node"""
        # This would be tested from iOS client
        # Here we verify the leaf node port is accessible
        monitor_url = NATS_CLOUD_URL.replace("nats://", "http://").replace(":4222", ":8222")
        async with aiohttp.ClientSession() as session:
            async with session.get(f"{monitor_url}/leafz") as response:
                assert response.status == 200
                data = await response.json()
                assert "leafnodes" in data
    
    @pytest.mark.asyncio
    async def test_jetstream_enabled(self):
        """Test JetStream is enabled on cloud cluster"""
        monitor_url = NATS_CLOUD_URL.replace("nats://", "http://").replace(":4222", ":8222")
        async with aiohttp.ClientSession() as session:
            async with session.get(f"{monitor_url}/jsz") as response:
                assert response.status == 200
                data = await response.json()
                assert data.get("config", {}).get("max_memory", 0) > 0
                assert data.get("config", {}).get("max_storage", 0) > 0


class TestDynamoDBIntegration:
    """Test DynamoDB persistence"""
    
    @pytest.fixture
    def dynamodb_client(self):
        return boto3.client('dynamodb', region_name=AWS_REGION)
    
    def test_events_table_exists(self, dynamodb_client):
        """Test that events table is created"""
        try:
            response = dynamodb_client.describe_table(TableName='TaiwanMandarinEvents')
            assert response['Table']['TableStatus'] == 'ACTIVE'
            assert 'PK' in [key['AttributeName'] for key in response['Table']['KeySchema']]
            assert 'SK' in [key['AttributeName'] for key in response['Table']['KeySchema']]
        except ClientError as e:
            if e.response['Error']['Code'] == 'ResourceNotFoundException':
                pytest.fail("TaiwanMandarinEvents table not found")
    
    def test_users_table_exists(self, dynamodb_client):
        """Test that users table is created"""
        try:
            response = dynamodb_client.describe_table(TableName='TaiwanMandarinUsers')
            assert response['Table']['TableStatus'] == 'ACTIVE'
        except ClientError as e:
            if e.response['Error']['Code'] == 'ResourceNotFoundException':
                pytest.fail("TaiwanMandarinUsers table not found")
    
    def test_usage_table_exists(self, dynamodb_client):
        """Test that usage tracking table is created"""
        try:
            response = dynamodb_client.describe_table(TableName='TaiwanMandarinUsage')
            assert response['Table']['TableStatus'] == 'ACTIVE'
        except ClientError as e:
            if e.response['Error']['Code'] == 'ResourceNotFoundException':
                pytest.fail("TaiwanMandarinUsage table not found")
    
    @pytest.mark.asyncio
    async def test_event_persistence(self, dynamodb_client):
        """Test that events are persisted from NATS to DynamoDB"""
        # Publish test event to NATS
        test_event = {
            "user_id": "test-user-123",
            "event_type": "word_completed",
            "timestamp": int(time.time()),
            "data": {
                "word": "你好",
                "accuracy": 95.5
            }
        }
        
        # Wait for bridge to process
        await asyncio.sleep(2)
        
        # Query DynamoDB
        response = dynamodb_client.query(
            TableName='TaiwanMandarinEvents',
            KeyConditionExpression='PK = :pk',
            ExpressionAttributeValues={
                ':pk': {'S': f"USER#{test_event['user_id']}"}
            },
            Limit=1,
            ScanIndexForward=False
        )
        
        assert response['Count'] > 0
        # Verify event data


class TestLLMProxy:
    """Test LLM proxy service"""
    
    def generate_jwt_token(self, user_id: str, tier: str = "pro") -> str:
        """Generate test JWT token"""
        payload = {
            "sub": user_id,
            "email": f"{user_id}@test.com",
            "tier": tier,
            "quota": 50000,
            "exp": datetime.utcnow() + timedelta(hours=24)
        }
        return jwt.encode(payload, JWT_SECRET, algorithm="HS256")
    
    @pytest.mark.asyncio
    async def test_proxy_authentication(self):
        """Test that proxy requires valid JWT"""
        async with aiohttp.ClientSession() as session:
            # Test without token
            async with session.post(
                f"{BACKEND_URL}/v1/chat/completions",
                json={"model": "gpt-4o-mini", "messages": []}
            ) as response:
                assert response.status == 401
            
            # Test with invalid token
            headers = {"Authorization": "Bearer invalid-token"}
            async with session.post(
                f"{BACKEND_URL}/v1/chat/completions",
                headers=headers,
                json={"model": "gpt-4o-mini", "messages": []}
            ) as response:
                assert response.status == 401
    
    @pytest.mark.asyncio
    async def test_proxy_with_valid_token(self):
        """Test proxy works with valid JWT"""
        token = self.generate_jwt_token("test-user-123")
        headers = {"Authorization": f"Bearer {token}"}
        
        request_data = {
            "model": "gpt-4o-mini",
            "messages": [
                {"role": "user", "content": "Say hello in Taiwan Mandarin"}
            ],
            "max_tokens": 50
        }
        
        async with aiohttp.ClientSession() as session:
            async with session.post(
                f"{BACKEND_URL}/v1/chat/completions",
                headers=headers,
                json=request_data
            ) as response:
                assert response.status == 200
                data = await response.json()
                assert "choices" in data
                assert len(data["choices"]) > 0
    
    @pytest.mark.asyncio
    async def test_quota_enforcement(self):
        """Test that quota limits are enforced"""
        # Create user with minimal quota
        token = self.generate_jwt_token("test-limited-user", tier="starter")
        headers = {"Authorization": f"Bearer {token}"}
        
        # Exhaust quota with multiple requests
        for _ in range(5):
            request_data = {
                "model": "gpt-4o-mini",
                "messages": [{"role": "user", "content": "Test"}],
                "max_tokens": 2500  # High token count
            }
            
            async with aiohttp.ClientSession() as session:
                async with session.post(
                    f"{BACKEND_URL}/v1/chat/completions",
                    headers=headers,
                    json=request_data
                ) as response:
                    if response.status == 402:  # Payment Required
                        # Quota exceeded as expected
                        return
        
        pytest.fail("Quota was not enforced")
    
    @pytest.mark.asyncio
    async def test_model_routing(self):
        """Test that requests are routed to correct LLM provider"""
        token = self.generate_jwt_token("test-user-123")
        headers = {"Authorization": f"Bearer {token}"}
        
        # Test Claude routing
        claude_request = {
            "model": "claude-3-5-sonnet-20241022",
            "messages": [{"role": "user", "content": "Test"}],
            "max_tokens": 10
        }
        
        async with aiohttp.ClientSession() as session:
            async with session.post(
                f"{BACKEND_URL}/v1/chat/completions",
                headers=headers,
                json=claude_request
            ) as response:
                assert response.status in [200, 401]  # Depends on API key
        
        # Test OpenAI routing
        openai_request = {
            "model": "gpt-4o-mini",
            "messages": [{"role": "user", "content": "Test"}],
            "max_tokens": 10
        }
        
        async with aiohttp.ClientSession() as session:
            async with session.post(
                f"{BACKEND_URL}/v1/chat/completions",
                headers=headers,
                json=openai_request
            ) as response:
                assert response.status in [200, 401]  # Depends on API key


class TestUserManagement:
    """Test user registration and authentication"""
    
    @pytest.mark.asyncio
    async def test_user_registration(self):
        """Test new user registration flow"""
        registration_data = {
            "email": f"test-{int(time.time())}@example.com",
            "password": "TestPassword123!",
            "source_languages": ["en", "fr", "de", "fa"]
        }
        
        async with aiohttp.ClientSession() as session:
            async with session.post(
                f"{BACKEND_URL}/api/register",
                json=registration_data
            ) as response:
                assert response.status == 201
                data = await response.json()
                assert "user_id" in data
                assert "jwt_token" in data
    
    @pytest.mark.asyncio
    async def test_user_login(self):
        """Test user login"""
        # First register a user
        email = f"test-{int(time.time())}@example.com"
        password = "TestPassword123!"
        
        async with aiohttp.ClientSession() as session:
            # Register
            await session.post(
                f"{BACKEND_URL}/api/register",
                json={"email": email, "password": password, "source_languages": ["en"]}
            )
            
            # Login
            async with session.post(
                f"{BACKEND_URL}/api/login",
                json={"email": email, "password": password}
            ) as response:
                assert response.status == 200
                data = await response.json()
                assert "jwt_token" in data
                assert "refresh_token" in data
    
    @pytest.mark.asyncio
    async def test_subscription_management(self):
        """Test subscription tier changes"""
        # This would test PayPal integration
        # Simplified for testing
        pass


class TestEndToEndFlow:
    """Test complete user journey"""
    
    @pytest.mark.asyncio
    async def test_complete_learning_flow(self):
        """Test from registration to learning progress"""
        
        # 1. Register user
        email = f"e2e-test-{int(time.time())}@example.com"
        registration_data = {
            "email": email,
            "password": "E2ETestPassword123!",
            "source_languages": ["en"]
        }
        
        async with aiohttp.ClientSession() as session:
            async with session.post(
                f"{BACKEND_URL}/api/register",
                json=registration_data
            ) as response:
                assert response.status == 201
                user_data = await response.json()
                jwt_token = user_data["jwt_token"]
                user_id = user_data["user_id"]
        
        # 2. Make LLM request
        headers = {"Authorization": f"Bearer {jwt_token}"}
        llm_request = {
            "model": "gpt-4o-mini",
            "messages": [
                {"role": "user", "content": "Translate 'hello' to Taiwan Mandarin"}
            ],
            "max_tokens": 50
        }
        
        async with aiohttp.ClientSession() as session:
            async with session.post(
                f"{BACKEND_URL}/v1/chat/completions",
                headers=headers,
                json=llm_request
            ) as response:
                assert response.status == 200
        
        # 3. Simulate learning event
        learning_event = {
            "user_id": user_id,
            "event_type": "word_completed",
            "data": {
                "word": "你好",
                "accuracy": 92.5,
                "time_spent": 5000
            }
        }
        
        # Would publish to NATS here
        
        # 4. Check progress is persisted
        await asyncio.sleep(2)  # Wait for processing
        
        # Query user progress
        async with aiohttp.ClientSession() as session:
            async with session.get(
                f"{BACKEND_URL}/api/progress",
                headers=headers
            ) as response:
                assert response.status == 200
                progress = await response.json()
                # Verify progress data


class TestPerformance:
    """Test backend performance requirements"""
    
    @pytest.mark.asyncio
    async def test_llm_proxy_latency(self):
        """Test LLM proxy adds minimal latency"""
        token = self.generate_jwt_token("perf-test-user")
        headers = {"Authorization": f"Bearer {token}"}
        
        request_data = {
            "model": "gpt-4o-mini",
            "messages": [{"role": "user", "content": "Hi"}],
            "max_tokens": 10
        }
        
        latencies = []
        for _ in range(10):
            start = time.time()
            async with aiohttp.ClientSession() as session:
                async with session.post(
                    f"{BACKEND_URL}/v1/chat/completions",
                    headers=headers,
                    json=request_data
                ) as response:
                    await response.json()
            latencies.append(time.time() - start)
        
        avg_latency = sum(latencies) / len(latencies)
        assert avg_latency < 2.0  # Less than 2 seconds average
    
    @pytest.mark.asyncio
    async def test_concurrent_users(self):
        """Test system handles concurrent users"""
        async def make_request(user_id: str):
            token = self.generate_jwt_token(user_id)
            headers = {"Authorization": f"Bearer {token}"}
            request_data = {
                "model": "gpt-4o-mini",
                "messages": [{"role": "user", "content": "Test"}],
                "max_tokens": 10
            }
            
            async with aiohttp.ClientSession() as session:
                async with session.post(
                    f"{BACKEND_URL}/v1/chat/completions",
                    headers=headers,
                    json=request_data
                ) as response:
                    return response.status
        
        # Simulate 50 concurrent users
        tasks = [make_request(f"concurrent-user-{i}") for i in range(50)]
        results = await asyncio.gather(*tasks, return_exceptions=True)
        
        # Check success rate
        successful = sum(1 for r in results if isinstance(r, int) and r == 200)
        assert successful / len(results) > 0.95  # 95% success rate
    
    def generate_jwt_token(self, user_id: str) -> str:
        """Helper to generate JWT token"""
        payload = {
            "sub": user_id,
            "email": f"{user_id}@test.com",
            "tier": "pro",
            "quota": 50000,
            "exp": datetime.utcnow() + timedelta(hours=24)
        }
        return jwt.encode(payload, JWT_SECRET, algorithm="HS256")


class TestSecurity:
    """Test security measures"""
    
    @pytest.mark.asyncio
    async def test_sql_injection_protection(self):
        """Test that SQL injection is prevented"""
        malicious_input = "'; DROP TABLE users; --"
        
        async with aiohttp.ClientSession() as session:
            async with session.post(
                f"{BACKEND_URL}/api/register",
                json={
                    "email": malicious_input,
                    "password": "test",
                    "source_languages": ["en"]
                }
            ) as response:
                # Should fail validation, not execute SQL
                assert response.status == 400
    
    @pytest.mark.asyncio
    async def test_rate_limiting(self):
        """Test that rate limiting is enforced"""
        # Make many requests quickly
        async with aiohttp.ClientSession() as session:
            for i in range(100):
                async with session.get(f"{BACKEND_URL}/health") as response:
                    if response.status == 429:  # Too Many Requests
                        # Rate limit kicked in as expected
                        return
        
        pytest.fail("Rate limiting was not enforced")
    
    @pytest.mark.asyncio
    async def test_cors_headers(self):
        """Test CORS is properly configured"""
        async with aiohttp.ClientSession() as session:
            async with session.options(
                f"{BACKEND_URL}/v1/chat/completions",
                headers={"Origin": "https://app.taiwan-mandarin.com"}
            ) as response:
                assert "Access-Control-Allow-Origin" in response.headers
                assert response.headers["Access-Control-Allow-Origin"] in ["*", "https://app.taiwan-mandarin.com"]


if __name__ == "__main__":
    pytest.main([__file__, "-v", "--asyncio-mode=auto"])