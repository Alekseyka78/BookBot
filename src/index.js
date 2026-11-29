
export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/") {
      return Response.json({
        ok: true,
        service: "BookBot",
        status: "running"
      });
    }

    return new Response("Not Found", { status: 404 });
  }
};

