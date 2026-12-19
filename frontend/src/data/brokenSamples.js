export const BROKEN_SAMPLES = [
  {
    id: "broken-dockerfile",
    label: "Broken Dockerfile",
    badge: "Docker",
    filename: "Dockerfile",
    inputType: "dockerfile",
    description: "Invalid CMD JSON quotes, root user, broken cache layer, and port mismatch",
    content: `FROM node:latest

WORKDIR /app

COPY . .
RUN npm install

ENV PORT=3000
EXPOSE 8080

CMD ['node', 'src/server.js']`,
  },
  {
    id: "broken-k8s-yaml",
    label: "Broken K8s YAML",
    badge: "Kubernetes",
    filename: "deployment.yaml",
    inputType: "kubernetes-yaml",
    description: "Selector label mismatch, broken ports YAML syntax, probe port bug, no limits",
    content: `apiVersion: apps/v1
kind: Deployment
metadata:
  name: payments-api
  namespace: production
spec:
  replicas: 3
  selector:
    matchLabels:
      app: payment-service
  template:
    metadata:
      labels:
        app: payments-api
    spec:
      containers:
        - name: payments-api
          image: ghcr.io/opspatch/payments-api:latest
          ports:
            containerPort: 8080
          readinessProbe:
            httpGet:
              path: /healthz
              port: 3000
            initialDelaySeconds: 5
            periodSeconds: 10`,
  },
  {
    id: "broken-crash-log",
    label: "Node.js CrashLoopBackOff",
    badge: "Crash Log",
    filename: "payments-pod-crash.log",
    inputType: "crash-log",
    description: "ECONNREFUSED localhost DB inside pod, missing env var, and EADDRINUSE exit",
    content: `2026-12-19T08:41:12.104Z [INFO]  Starting payments-api v2.4.1 (Node.js v22.11.0)
2026-12-19T08:41:12.118Z [WARN]  Environment variable MONGO_URI is not set; falling back to mongodb://127.0.0.1:27017/payments
2026-12-19T08:41:12.122Z [WARN]  Environment variable JWT_SECRET is undefined
2026-12-19T08:41:15.209Z [ERROR] MongooseServerSelectionError: connect ECONNREFUSED 127.0.0.1:27017
    at _handleConnectionErrors (/app/node_modules/mongoose/lib/connection.js:897:11)
    at NativeConnection.openUri (/app/node_modules/mongoose/lib/connection.js:848:11)
    at async connectDatabase (/app/src/config/db.js:14:5)
2026-12-19T08:41:15.211Z [ERROR] UnhandledPromiseRejection: TypeError: Cannot read properties of undefined (reading 'length')
    at validateAuthConfig (/app/src/middleware/auth.js:22:28)
    at startServer (/app/src/server.js:31:3)
2026-12-19T08:41:15.215Z [FATAL] Error: listen EADDRINUSE: address already in use :::3000
    at Server.setupListenHandle [as _listen2] (node:net:1908:16)
    at listenInCluster (node:net:1965:12)
npm error Lifecycle script 'start' failed with error:
npm error   code 1
npm error   path /app
kubectl describe pod payments-api-7c9f8b6d4-xk2pq -> Last State: Terminated (Reason: Error, Exit Code: 1) | Status: CrashLoopBackOff (Restarts: 6)`,
  },
];
