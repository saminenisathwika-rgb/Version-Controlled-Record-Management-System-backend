require('dotenv').config();
const app = require('./src/app');
const connectDB = require('./src/config/db');

const PORT = process.env.PORT || 5000;

(async () => {
  ['MONGO_URI', 'JWT_SECRET'].forEach((key) => {
    if (!process.env[key]) {
      console.error(`Missing required environment variable: ${key}`);
      process.exit(1);
    }
  });

  await connectDB();
  app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
})();
