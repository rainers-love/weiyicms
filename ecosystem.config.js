/**
 * PM2 生产环境部署配置文件 (ecosystem.config.js)
 * 启动命令: pm2 start ecosystem.config.js --env production
 */
module.exports = {
  apps: [
    {
      name: 'weiyicms',
      script: 'server.js',
      cwd: './',
      instances: 'max',       // 多核 CPU 自动开启 Cluster 集群负载均衡
      exec_mode: 'cluster',
      autorestart: true,
      watch: false,           // 生产环境关闭文件监视
      max_memory_restart: '1G',
      env_production: {
        NODE_ENV: 'production',
        PORT: 3000
      },
      env_development: {
        NODE_ENV: 'development',
        PORT: 3000
      },
      log_date_format: 'YYYY-MM-DD HH:mm:ss',
      error_file: './cache/logs/pm2-error.log',
      out_file: './cache/logs/pm2-out.log',
      merge_logs: true
    }
  ]
};
