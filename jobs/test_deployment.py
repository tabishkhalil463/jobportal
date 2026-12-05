from io import BytesIO

from boto3.s3.transfer import TransferConfig
from botocore.config import Config
from botocore.response import StreamingBody
from botocore.stub import Stubber
from django.core.files.base import ContentFile
from django.test import SimpleTestCase
from storages.backends.s3 import S3Storage


class PrivateStorageTests(SimpleTestCase):
    def test_private_s3_upload_read_download_link_and_delete(self):
        storage = S3Storage(
            access_key="test-key", secret_key="test-secret", bucket_name="jobportal-private",
            endpoint_url="https://example.storage.supabase.co/storage/v1/s3",
            region_name="us-east-1", default_acl=None, file_overwrite=True,
            querystring_auth=True, querystring_expire=60,
            transfer_config=TransferConfig(use_threads=False),
            client_config=Config(signature_version="s3v4", s3={"addressing_style": "path"},
                                 request_checksum_calculation="when_required",
                                 response_checksum_validation="when_required"),
        )
        content = b"%PDF-1.4 test resume"
        key = "resumes/test.pdf"
        with Stubber(storage.connection.meta.client) as remote:
            remote.add_response("put_object", {}, expected_params=None)
            self.assertEqual(storage.save(key, ContentFile(content)), key)
            remote.add_response("head_object", {"ContentLength": len(content)}, expected_params=None)
            remote.add_response("get_object", {
                "Body": StreamingBody(BytesIO(content), len(content)), "ContentLength": len(content),
            }, expected_params=None)
            with storage.open(key, "rb") as saved:
                self.assertEqual(saved.read(), content)
            url = storage.url(key)
            self.assertIn("X-Amz-Signature=", url)
            self.assertIn("X-Amz-Expires=60", url)
            remote.add_response("delete_object", {}, {"Bucket": "jobportal-private", "Key": key})
            storage.delete(key)
            remote.assert_no_pending_responses()
        self.assertIsNone(storage.default_acl)
