export async function POST(request: Request) {
  const body = await request.text();

  console.log("Whop webhook received:", body);

  return Response.json({
    success: true,
    message: "Whop webhook received",
  });
}

export async function GET() {
  return Response.json({
    status: "ok",
    message: "Whop webhook endpoint is working",
  });
}
