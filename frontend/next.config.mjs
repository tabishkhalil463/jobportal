const djangoOrigin = new URL(process.env.DJANGO_BASE_URL ?? "http://127.0.0.1:8001").origin;

const config = {
  trailingSlash: true,

  async rewrites() {
    return {
      fallback: [
        { source: "/static/:asset*", destination: `${djangoOrigin}/static/:asset*` },
        { source: "/media/:asset*", destination: `${djangoOrigin}/media/:asset*` },
        { source: "/:path+/", destination: `${djangoOrigin}/:path+/` },
      ],
    };
  },
};

export default config;
