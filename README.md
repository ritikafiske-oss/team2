# URL Shortener and QR Code Generator API

A powerful RESTful API built with Node.js, Express, and MySQL for URL shortening with comprehensive analytics and QR code generation capabilities.

## Features

- **URL Shortening**: Convert long URLs into short, shareable links
- **Custom Aliases**: Create memorable custom short URLs
- **QR Code Generation**: Automatic QR code generation for shortened URLs
- **Analytics Dashboard**: Track clicks, geolocation, devices, browsers, and referrers
- **User Authentication**: Secure user accounts to manage URLs
- **Expiration Support**: Set expiration dates for temporary links
- **Anonymous URLs**: Create short URLs without an account
- **Active/Inactive Toggle**: Enable or disable shortened URLs

## Project Structure

```
url-shortener-qr/
├── src/
│   ├── config/
│   │   ├── database.js          # MySQL connection configuration
│   │   └── redis.js             # Redis cache configuration (optional)
│   ├── controllers/
│   │   ├── authController.js    # Authentication logic
│   │   ├── urlController.js     # URL shortening operations
│   │   ├── qrController.js      # QR code generation
│   │   └── analyticsController.js # Analytics and statistics
│   ├── models/
│   │   ├── User.js              # User model
│   │   ├── Url.js               # URL model
│   │   └── Analytics.js         # Analytics model
│   ├── routes/
│   │   ├── authRoutes.js        # Authentication routes
│   │   ├── urlRoutes.js         # URL management routes
│   │   ├── qrRoutes.js          # QR code routes
│   │   ├── analyticsRoutes.js   # Analytics routes
│   │   └── redirectRoutes.js    # Redirect handling
│   ├── middleware/
│   │   ├── authMiddleware.js    # JWT verification
│   │   ├── validators.js        # Request validation
│   │   ├── rateLimiter.js       # Rate limiting
│   │   └── errorHandler.js      # Global error handler
│   ├── utils/
│   │   ├── jwt.js               # JWT utilities
│   │   ├── codeGenerator.js     # Short code generation
│   │   ├── qrGenerator.js       # QR code utilities
│   │   ├── analyticsTracker.js  # Analytics tracking
│   │   └── responseHelper.js    # Standardized responses
│   └── server.js                # Application entry point
├── tests/
│   ├── auth.test.js
│   ├── url.test.js
│   ├── qr.test.js
│   └── analytics.test.js
├── docs/
│   └── API_DOCUMENTATION.md     # Complete API documentation
├── public/
│   └── qr-codes/                # Generated QR code storage
├── .env.example
├── .gitignore
├── package.json
└── README.md
```

## Prerequisites

- Node.js (v16 or higher)
- MySQL (v8 or higher)
- Redis (optional, for caching)
- npm or yarn

## Installation

1. **Clone the repository**
   ```bash
   cd url-shortener-qr
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Set up environment variables**
   ```bash
   cp .env.example .env
   ```
   
   Edit `.env` and configure:
   ```
   PORT=3000
   DB_HOST=localhost
   DB_USER=root
   DB_PASSWORD=your_password
   DB_NAME=url_shortener_db
   JWT_SECRET=your_jwt_secret_key
   JWT_EXPIRE=24h
   BASE_URL=http://localhost:3000
   NODE_ENV=development
   REDIS_HOST=localhost
   REDIS_PORT=6379
   ```

4. **Set up the database**
   
   Create the database:
   ```sql
   CREATE DATABASE url_shortener_db;
   USE url_shortener_db;
   ```
   
   Run the schema (see `docs/API_DOCUMENTATION.md` for complete SQL):
   ```sql
   -- Users table
   CREATE TABLE users (
     id INT PRIMARY KEY AUTO_INCREMENT,
     username VARCHAR(50) UNIQUE NOT NULL,
     email VARCHAR(100) UNIQUE NOT NULL,
     password_hash VARCHAR(255) NOT NULL,
     created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
     updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
   );

   -- URLs table
   CREATE TABLE urls (
     id INT PRIMARY KEY AUTO_INCREMENT,
     user_id INT,
     original_url VARCHAR(2048) NOT NULL,
     short_code VARCHAR(10) UNIQUE NOT NULL,
     custom_alias VARCHAR(50) UNIQUE,
     title VARCHAR(200),
     description TEXT,
     qr_code_path VARCHAR(255),
     click_count INT DEFAULT 0,
     is_active BOOLEAN DEFAULT TRUE,
     expires_at TIMESTAMP NULL,
     created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
     updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
     FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
     INDEX idx_short_code (short_code),
     INDEX idx_user_id (user_id),
     INDEX idx_custom_alias (custom_alias)
   );

   -- Analytics table
   CREATE TABLE url_analytics (
     id INT PRIMARY KEY AUTO_INCREMENT,
     url_id INT NOT NULL,
     ip_address VARCHAR(45),
     user_agent TEXT,
     referer VARCHAR(2048),
     country VARCHAR(100),
     city VARCHAR(100),
     device_type VARCHAR(50),
     browser VARCHAR(50),
     os VARCHAR(50),
     clicked_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
     FOREIGN KEY (url_id) REFERENCES urls(id) ON DELETE CASCADE,
     INDEX idx_url_id (url_id),
     INDEX idx_clicked_at (clicked_at)
   );
   ```

5. **Create QR code directory**
   ```bash
   mkdir -p public/qr-codes
   ```

6. **Start the server**
   ```bash
   # Development mode with auto-reload
   npm run dev
   
   # Production mode
   npm start
   ```

## API Endpoints

### Authentication
- `POST /api/v1/auth/register` - Register a new user
- `POST /api/v1/auth/login` - Login user
- `POST /api/v1/auth/logout` - Logout user

### URL Management
- `POST /api/v1/urls/shorten` - Shorten a URL (anonymous or authenticated)
- `GET /api/v1/urls` - Get user's URLs (authenticated)
- `GET /api/v1/urls/:shortCode` - Get URL details
- `PUT /api/v1/urls/:shortCode` - Update URL
- `DELETE /api/v1/urls/:shortCode` - Delete URL
- `PATCH /api/v1/urls/:shortCode/toggle` - Toggle active status

### QR Code
- `GET /api/v1/urls/:shortCode/qr` - Generate/view QR code
- `GET /api/v1/urls/:shortCode/qr/download` - Download QR code

### Analytics
- `GET /api/v1/urls/:shortCode/analytics` - Get detailed analytics
- `GET /api/v1/analytics/dashboard` - Get dashboard statistics

### Redirect
- `GET /:shortCode` - Redirect to original URL and track analytics

For complete API documentation with request/response examples, see `docs/API_DOCUMENTATION.md`.

## Usage Examples

### Shorten a URL (Anonymous)
```bash
curl -X POST http://localhost:3000/api/v1/urls/shorten \
  -H "Content-Type: application/json" \
  -d '{
    "original_url": "https://www.example.com/very/long/url"
  }'
```

### Shorten with Custom Alias (Authenticated)
```bash
curl -X POST http://localhost:3000/api/v1/urls/shorten \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d '{
    "original_url": "https://www.example.com/very/long/url",
    "custom_alias": "mylink",
    "title": "My Website",
    "expires_at": "2024-12-31T23:59:59Z"
  }'
```

### Get QR Code
```bash
# View QR code
curl http://localhost:3000/api/v1/urls/abc123/qr?size=500&format=png

# Download QR code
curl -O http://localhost:3000/api/v1/urls/abc123/qr/download
```

### Get Analytics
```bash
curl http://localhost:3000/api/v1/urls/abc123/analytics \
  -H "Authorization: Bearer YOUR_TOKEN"
```

## Testing

```bash
# Run all tests
npm test

# Run tests with coverage
npm run test:coverage

# Run tests in watch mode
npm run test:watch
```

## Development Scripts

```bash
# Start development server with auto-reload
npm run dev

# Run linter
npm run lint

# Format code
npm run format

# Check for security vulnerabilities
npm audit
```

## Analytics Features

The API tracks comprehensive analytics for each shortened URL:

- **Click Tracking**: Total clicks and unique visitors
- **Geolocation**: Country and city of visitors
- **Device Information**: Desktop, mobile, or tablet
- **Browser Analytics**: Browser types and versions
- **Operating System**: OS distribution
- **Referrer Tracking**: Traffic sources
- **Time-based Analysis**: Clicks by day, week, or month

## QR Code Customization

Generate customized QR codes with:
- **Size**: 100px to 1000px
- **Format**: PNG or SVG
- **Colors**: Custom foreground and background colors
- **Error Correction**: Built-in error correction

## Security Features

- JWT-based authentication
- Password hashing with bcrypt
- Rate limiting (10/hour anonymous, 100/hour authenticated)
- URL validation and sanitization
- Prevention of self-shortening
- SQL injection prevention
- XSS protection
- Security headers with Helmet
- Optional CAPTCHA support
- Safe browsing API integration (optional)

## Performance Optimizations

- Database indexing on frequently queried fields
- Redis caching for popular URLs (optional)
- Asynchronous analytics tracking
- Connection pooling
- CDN support for QR codes
- Efficient pagination

## Technologies Used

- **Node.js** - Runtime environment
- **Express** - Web framework
- **MySQL** - Database
- **JWT** - Authentication
- **bcryptjs** - Password hashing
- **qrcode** - QR code generation
- **nanoid** - Short code generation
- **geoip-lite** - IP geolocation
- **ua-parser-js** - User agent parsing
- **express-validator** - Request validation
- **helmet** - Security headers
- **redis** - Caching (optional)

## Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## Roadmap

- [ ] Bulk URL shortening
- [ ] API key authentication for integrations
- [ ] Webhook notifications
- [ ] Advanced analytics dashboard UI
- [ ] Link preview generation
- [ ] A/B testing for URLs
- [ ] Team collaboration features
- [ ] Export analytics to CSV/PDF

## License

MIT

## Support

For issues and questions, please open an issue on the repository.
