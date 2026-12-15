# 基于官方轻量 Node 镜像
FROM node:20-alpine

WORKDIR /app

# 安装依赖
COPY package*.json ./
RUN npm install --production --registry=https://registry.npmmirror.com

# 拷贝项目源码
COPY . .

# 暴露端口
EXPOSE 3000

ENV NODE_ENV=production
ENV PORT=3000

# 启动服务
CMD ["node", "server.js"]
