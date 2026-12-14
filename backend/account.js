const bcrypt = require('bcryptjs');
const { createHash, randomBytes } = require('node:crypto');

const SESSION_AGE = 7 * 24 * 60 * 60 * 1000;
const COOKIE = 'mobile_center_session';

function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}

function digest(value) {
  return createHash('sha256').update(value).digest('hex');
}

function sessionToken(req) {
  return req.headers.cookie?.match(/(?:^|; *)mobile_center_session=([a-f0-9]{64})(?:;|$)/)?.[1];
}

function writeCookie(req, res, token, age) {
  const flags = '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + age;
  res.setHeader('Set-Cookie', COOKIE + '=' + token + flags + (req.secure ? '; Secure' : ''));
}

function createAccounts(database) {
  async function current(req) {
    const token = sessionToken(req);
    if (!token || !database.configured) return null;
    const db = await database.get();
    const session = await db.collection('sessions').findOne({ _id: digest(token), expiresAt: { $gt: new Date() } });
    return session ? db.collection('users').findOne({ _id: session.userId }) : null;
  }

  async function required(req) {
    const user = await current(req);
    if (!user) fail(401, 'Please log in to continue.');
    return user;
  }

  async function logout(req, res) {
    const token = sessionToken(req);
    if (token && database.configured) {
      const db = await database.get();
      await db.collection('sessions').deleteOne({ _id: digest(token) });
    }
    writeCookie(req, res, '', 0);
  }

  async function start(req, res, user) {
    await logout(req, res);
    const db = await database.accounts();
    const token = randomBytes(32).toString('hex');
    await db.collection('sessions').insertOne({
      _id: digest(token), userId: user._id, expiresAt: new Date(Date.now() + SESSION_AGE),
    });
    writeCookie(req, res, token, Math.floor(SESSION_AGE / 1000));
  }

  function credentials(body) {
    const email = typeof body?.email === 'string' ? body.email.trim() : '';
    const password = body?.password;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 ||
        typeof password !== 'string' || Buffer.byteLength(password) > 72 || password.length < 6) {
      fail(400, 'Enter a valid email and a password of at least 6 characters (up to 72 bytes).');
    }
    return { email, password };
  }

  async function register(req, res) {
    const { email, password } = credentials(req.body);
    const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
    if (name.length < 3 || name.length > 60) fail(400, 'Enter a name between 3 and 60 characters.');
    const db = await database.accounts();
    const users = db.collection('users');
    const normalized = email.toLowerCase();
    if (await users.findOne({ email: normalized }, { collation: { locale: 'en', strength: 2 } })) {
      fail(409, 'An account with this email already exists.');
    }
    const user = { name, email: normalized, password: await bcrypt.hash(password, 12), cart: [], favorites: [], orders: [] };
    try {
      const result = await users.insertOne(user);
      user._id = result.insertedId;
    } catch (error) {
      if (error.code === 11000) fail(409, 'An account with this email already exists.');
      throw error;
    }
    await start(req, res, user);
    return user;
  }

  async function login(req, res) {
    const { email, password } = credentials(req.body);
    const db = await database.accounts();
    const user = await db.collection('users').findOne(
      { email }, { collation: { locale: 'en', strength: 2 } },
    );
    if (!user || !await bcrypt.compare(password, user.password)) fail(401, 'Invalid email or password.');
    await start(req, res, user);
    return user;
  }

  return { current, required, login, register, logout };
}

module.exports = { createAccounts, fail };
