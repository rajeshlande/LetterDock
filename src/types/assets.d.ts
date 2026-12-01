declare module '*.ttf?inline' { const data: string; export default data }
declare module '*.ttf?url' { const url: string; export default url }
declare module '*.ttf?url&no-inline' { const url: string; export default url }
declare module '*.png?inline' { const data: string; export default data }
declare module 'html-to-pdfmake' {
  const htmlToPdfmake: (html: string, options?: unknown) => unknown
  export default htmlToPdfmake
}
