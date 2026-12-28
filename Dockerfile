# syntax=docker/dockerfile:1
FROM node:22.23.4-alpine AS build

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

COPY . .
ARG VITE_API_URL=
ENV VITE_API_URL=$VITE_API_URL
# «La caja física manda» (#133/#140): se enciende junto con CAJA_FISICA_MANDA del backend.
# Sin pasarla al build queda apagada aunque el código esté en main (auditoría A-01).
ARG VITE_CAJA_FISICA_MANDA=false
ENV VITE_CAJA_FISICA_MANDA=$VITE_CAJA_FISICA_MANDA
RUN npm run build

# 1.30 es la rama stable de nginx; el tag menor recibe los parches de Alpine.
FROM nginx:1.30-alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY nginx/security-headers.conf /etc/nginx/snippets/security-headers.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80
