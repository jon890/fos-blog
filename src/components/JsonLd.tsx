/** 값에 든 `</script>` 가 태그를 닫지 않도록 `<` 를 JSON 이스케이프로 바꾼다. */
function serializeJsonLd(jsonLd: object): string {
  return JSON.stringify(jsonLd).replace(/</g, "\\u003c");
}

interface WebsiteJsonLdProps {
  url: string;
  name: string;
  description: string;
}

export function WebsiteJsonLd({ url, name, description }: WebsiteJsonLdProps) {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    url,
    name,
    description,
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
    />
  );
}

interface ArticleJsonLdProps {
  url: string;
  title: string;
  description: string;
  datePublished?: string;
  dateModified?: string;
  authorName: string;
  authorUrl?: string;
  images?: string[];
}

export function ArticleJsonLd({
  url,
  title,
  description,
  datePublished,
  dateModified,
  authorName,
  authorUrl,
  images = [],
}: ArticleJsonLdProps) {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": url,
    },
    headline: title,
    description,
    image: images,
    ...(datePublished && { datePublished }),
    ...(dateModified
      ? { dateModified }
      : datePublished && { dateModified: datePublished }),
    author: {
      "@type": "Person",
      name: authorName,
      url: authorUrl,
    },
    publisher: {
      "@type": "Organization",
      name: "FOS Study",
      logo: {
        "@type": "ImageObject",
        url: `${url.split("/").slice(0, 3).join("/")}/logo.png`,
        width: 512,
        height: 512,
      },
    },
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
    />
  );
}

interface BreadcrumbJsonLdProps {
  items: { name: string; url: string }[];
}

export function BreadcrumbJsonLd({ items }: BreadcrumbJsonLdProps) {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: item.url,
    })),
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
    />
  );
}
