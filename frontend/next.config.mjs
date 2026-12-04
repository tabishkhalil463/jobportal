const djangoOrigin = new URL(process.env.DJANGO_BASE_URL ?? "http://127.0.0.1:8001").origin;

const config = {
  trailingSlash: true,

  async headers() {
    return [{ source: "/reset/:path*/", headers: [{ key: "Referrer-Policy", value: "no-referrer" }] }];
  },

  async rewrites() {
    return {
      beforeFiles: [
        { source: "/api/:path+/", destination: `${djangoOrigin}/api/:path+/` },
        { source: "/admin/:path*/", destination: `${djangoOrigin}/admin/:path*/` },
        { source: "/logout/", destination: `${djangoOrigin}/logout/` },
        { source: "/static/:asset*", destination: `${djangoOrigin}/static/:asset*` },
      ],
    };
  },
};

export default config;
