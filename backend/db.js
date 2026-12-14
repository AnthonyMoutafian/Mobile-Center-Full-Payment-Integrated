const { MongoClient } = require('mongodb');

function createDatabase(uri, name) {
  let connection;
  let accountIndexes;

  async function get() {
    if (!uri) {
      throw Object.assign(new Error('Accounts and checkout require a database connection.'), { status: 503 });
    }
    if (!connection) {
      const client = new MongoClient(uri, { maxPoolSize: 8, serverSelectionTimeoutMS: 5000 });
      connection = client.connect().then(() => client.db(name)).catch(async (error) => {
        connection = undefined;
        await client.close().catch(() => {});
        throw error;
      });
    }
    return connection;
  }

  async function accounts() {
    const db = await get();
    accountIndexes ??= Promise.all([
      db.collection('users').createIndex({ email: 1 }, { unique: true }),
      db.collection('sessions').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    ]).catch((error) => {
      accountIndexes = undefined;
      throw error;
    });
    await accountIndexes;
    return db;
  }

  return { get, accounts, configured: Boolean(uri) };
}

module.exports = { createDatabase };
