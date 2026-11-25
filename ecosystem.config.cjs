// pm2: one instance (the demo keeps its event cursor in a local file).
module.exports = {
  apps: [
    {
      name: 'partner-demo',
      script: 'src/main.ts',
      interpreter: 'node',
      instances: 1,
      autorestart: true,
      max_memory_restart: '300M',
      env: { NODE_ENV: 'production' },
    },
  ],
};
