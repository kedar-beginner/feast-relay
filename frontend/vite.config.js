const proxy = { "/api": process.env.API_TARGET || "http://localhost:3000" };
export default { server: { proxy, port: 5173 }, preview: { proxy } };
