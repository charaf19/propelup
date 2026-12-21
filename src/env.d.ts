declare namespace App {
  interface Locals { admin?: import('./server/auth').Session | null; }
}
