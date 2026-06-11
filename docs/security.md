# Security Guidelines

## Admin Authentication
All `/admin` endpoints are protected by an `x-api-key` header requirement. 
To access admin features (such as updating an order's status), the client must supply the `x-api-key` header with a value that matches the `ADMIN_API_KEY` configured in the backend environment. 

If this key is omitted or invalid, the server will return `401 Unauthorized`. If the server administrator forgets to configure the `ADMIN_API_KEY` in their environment variables, all admin routes will safely reject all incoming requests.

## Environment Variables
- **`ADMIN_API_KEY`**: Protects the admin panel routes. Should be a long, randomly generated secret.
- **`ENABLE_DEV_ROUTES`**: By default, development routes (like `/dev/*`) which expose internal state, flow traces, and cart data are disabled in production. Set this to `true` explicitly, or run the server with `NODE_ENV="development"` to access these debug routes.

## Future Webhook Signature Validation
Currently, the `/webhook` POST endpoint accepts incoming payloads based on standard HTTP POST requests. While Meta utilizes HTTPS by default, it is **highly recommended** to implement `X-Hub-Signature-256` payload validation before rolling this bot out to production environments.

Meta signs every payload with the `APP_SECRET` using SHA256. Validating this signature ensures that the incoming message authentically originated from Meta's servers and is not a spoofed request from a malicious third party attempting to interact with the bot.
