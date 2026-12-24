export default function NotFoundPage() {
    return (
        <section className="flex w-full min-h-dvh select-none bg-white dark:bg-black text-black dark:text-white items-center justify-center">
            <figure className="flex gap-3 items-center">
                <article className="text-2xl font-bold">404</article>
                <span className="w-px h-10 bg-black dark:bg-white"></span>
                <figcaption className="text-base">This page could not be found.</figcaption>
            </figure>
        </section>
    )
}