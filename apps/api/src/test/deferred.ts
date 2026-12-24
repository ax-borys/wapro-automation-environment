/** An answer the test gives later. */
export function deferred<T>() {
   const resolvers: Array<(value: T) => void> = [];
   const promise = new Promise<T>((resolve) => {
      resolvers.push(resolve);
   });

   return { promise, resolve: (value: T) => resolvers[0](value) };
}
