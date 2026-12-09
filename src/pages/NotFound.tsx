import { useLocation } from "react-router-dom";
import { useEffect } from "react";
import { Helmet } from "react-helmet-async";
import { tr } from "@/lib/i18n";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted">
      <Helmet>
        <title>Page not found — Whoop! Whoop!</title>
        <meta name="description" content="The page you're looking for doesn't exist. Head back to the Whoop! Whoop! homepage." />
        <meta name="robots" content="noindex" />
        <link rel="canonical" href={`https://whoop-whoop.com${location.pathname}`} />
        <meta property="og:title" content="Page not found — Whoop! Whoop!" />
        <meta property="og:description" content="The page you're looking for doesn't exist." />
        <meta property="og:url" content={`https://whoop-whoop.com${location.pathname}`} />
        <meta property="og:type" content="website" />
      </Helmet>
      <div className="text-center">
        <h1 className="mb-4 text-4xl font-bold">404</h1>
        <p className="mb-4 text-xl text-muted-foreground">{tr("Oops! Page not found")}</p>
        <a href="/" className="text-primary underline hover:text-primary/90">
          {tr("Return to Home")}
        </a>
      </div>
    </div>
  );
};

export default NotFound;
