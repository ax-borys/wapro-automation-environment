class RuntimeError extends Error {
   details?: Array<string>;

   constructor(msg: string, details?: Array<string>) {
      super(msg);
      this.name = 'RUNTIME_ERROR';
      this.details = details;
   }
}

export const runtimeError = (msg: string, details?: Array<string>) =>
   new RuntimeError(msg, details);
