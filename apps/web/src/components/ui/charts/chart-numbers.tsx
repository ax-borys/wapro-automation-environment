/** A chart's numbers as text, for screen readers. */
export const ChartNumbers = ({
   caption,
   rows,
}: {
   caption: string;
   rows: Array<{ name: string; text: string }>;
}) => (
   // A table ignores the height of sr-only, so its wrapper gets it.
   <div className="sr-only">
      <table>
         <caption>{caption}</caption>
         <tbody>
            {rows.map(({ name, text }) => (
               <tr key={name}>
                  <th scope="row">{name}</th>
                  <td>{text}</td>
               </tr>
            ))}
         </tbody>
      </table>
   </div>
);
