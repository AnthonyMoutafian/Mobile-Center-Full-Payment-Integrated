const path = require('node:path');
const { existsSync } = require('node:fs');
const { createServer } = require('node:http');

const envFile = path.join(__dirname, '.env.local');
if (existsSync(envFile)) process.loadEnvFile(envFile);
const { createApp } = require('./app');

const port = Number(process.env.PORT || 3000);
createServer(createApp()).listen(port, () => console.log('Mobile Center server listening on port ' + port));
