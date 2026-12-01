/** Laptop mode is deliberately loopback-only, regardless of HOST or network interfaces. */
export function listenLocal(server,port,onReady){
  return server.listen(port,'127.0.0.1',onReady);
}
