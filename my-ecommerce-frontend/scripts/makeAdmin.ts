// Gives an existing account the admin role.
// Usage (from my-ecommerce-frontend, reads MONGO_URI from .env.local):
//   bun run make-admin <user-email>
import mongoose from 'mongoose';
import { connectDB } from '../src/server/db';
import { User } from '../src/server/models';
import { EMAIL_COLLATION, normalizeEmail } from '../src/server/users';
import { EMAIL_REGEX } from '../src/server/orderAccess';

async function makeAdmin() {
  const email = normalizeEmail(process.argv[2]);
  if (!EMAIL_REGEX.test(email)) {
    console.error('❌ A valid email address is required.');
    console.error('Usage: bun run make-admin <user-email>');
    process.exit(1);
  }

  await connectDB();
  const user = await User.findOne({ email }).collation(EMAIL_COLLATION);

  if (!user) {
    console.error(`❌ No user with email "${email}".`);
    process.exitCode = 1;
  } else if (user.role === 'admin') {
    console.log(`ℹ️ "${email}" is already an admin.`);
  } else {
    user.role = 'admin';
    await user.save();
    console.log(`✅ "${email}" is now an admin.`);
  }

  await mongoose.disconnect();
}

makeAdmin().catch(async (error) => {
  console.error('❌ Could not update the user:', error);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
