// oddward.space -> www.oddward.space, keeping the path and query.
const redirectWorker = {
  fetch(request: Request): Response {
    const url = new URL(request.url);
    url.protocol = "https:";
    url.hostname = "www.oddward.space";
    url.port = "";
    return Response.redirect(url.toString(), 308);
  },
};

export default redirectWorker;
