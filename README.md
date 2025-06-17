# Temporal AI Financial Tools

Financial Tools for AI Applications built with Temporal

## Usage

1. Create a `.env` file:

```
TEMPORAL_HOST_PORT="<host and port>"
TEMPORAL_NAMESPACE="<namespace>"
TEMPORAL_CERT="-----BEGIN CERTIFICATE-----
<cert>
-----END CERTIFICATE-----"
TEMPORAL_CERT_KEY="-----BEGIN RSA PRIVATE KEY-----
<private key>
-----END RSA PRIVATE KEY-----"
OPENAI_API_KEY="<api key>"
```

2. Start the Worker

```sh
npm run worker
```


3. Run a workflow:

```sh
npm run client apple 2024,2023,2022,2021
```
