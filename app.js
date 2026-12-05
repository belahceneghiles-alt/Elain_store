
const productsGrid = document.getElementById("productsGrid");
const searchInput = document.getElementById("searchInput");
const categoriesContainer = document.getElementById("categories");
const emptyState = document.getElementById("emptyState");
const productCount = document.getElementById("productCount");

document.getElementById("year").textContent =
  new Date().getFullYear();

let allProducts = [];
let selectedCategory = "الكل";

// رابط صفحة Facebook الحالي
const FACEBOOK_PAGE_URL =
  "https://www.facebook.com/share/1ASPbtgLw2/";

// حماية النصوص التي تأتي من قاعدة البيانات
function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

// تنسيق السعر بالدينار الجزائري
function formatPrice(price) {
  return new Intl.NumberFormat("fr-DZ").format(price) + " DA";
}

// جلب المنتجات من Supabase
async function loadProducts() {
  productsGrid.innerHTML = "<p>جاري تحميل المنتجات...</p>";

  const { data, error } = await supabaseClient
    .from("products")
    .select("*")
    .eq("is_available", true)
    .order("created_at", { ascending: false });

  if (error) {
    console.error(error);
    productsGrid.innerHTML =
      "<p>تعذر تحميل المنتجات. حاول مرة أخرى لاحقاً.</p>";
    return;
  }

  allProducts = data || [];

  renderCategories();
  renderProducts();
}

// إنشاء التصنيفات
function renderCategories() {
  const categories = [
    "الكل",
    ...new Set(
      allProducts
        .map(product => product.category)
        .filter(Boolean)
    )
  ];

  categoriesContainer.innerHTML = categories.map(category => `
    <button
      class="category-btn ${selectedCategory === category ? "active" : ""}"
      data-category="${escapeHTML(category)}"
    >
      ${escapeHTML(category)}
    </button>
  `).join("");

  categoriesContainer.querySelectorAll(".category-btn")
    .forEach(button => {
      button.addEventListener("click", () => {
        selectedCategory = button.dataset.category;
        renderCategories();
        renderProducts();
      });
    });
}

// عرض المنتجات
function renderProducts() {
  const search = searchInput.value.trim().toLowerCase();

  const filteredProducts = allProducts.filter(product => {
    const matchesSearch =
      (product.name || "").toLowerCase().includes(search) ||
      (product.description || "").toLowerCase().includes(search);

    const matchesCategory =
      selectedCategory === "الكل" ||
      product.category === selectedCategory;

    return matchesSearch && matchesCategory;
  });

  productCount.textContent =
    filteredProducts.length + " منتجات";

  emptyState.hidden = filteredProducts.length !== 0;

  productsGrid.innerHTML = filteredProducts.map(product => {
    const image = product.image_url
      ? escapeHTML(product.image_url)
      : "";

    return `
      <article class="product-card">
        <img
          class="product-image"
          src="${image}"
          alt="${escapeHTML(product.name)}"
          loading="lazy"
          onerror="this.style.display='none'"
        >

        <div class="product-info">
          <h3 class="product-name">
            ${escapeHTML(product.name)}
          </h3>

          <p class="product-description">
            ${escapeHTML(product.description || "")}
          </p>

          <div class="product-bottom">
            <span class="product-price">
              ${formatPrice(product.price)}
            </span>

            <button
              class="order-button"
              data-product="${escapeHTML(product.id)}"
            >
              اطلب الآن
            </button>
          </div>
        </div>
      </article>
    `;
  }).join("");

  productsGrid.querySelectorAll(".order-button")
    .forEach(button => {
      button.addEventListener("click", () => {
        const product = allProducts.find(
          item => item.id === button.dataset.product
        );

        if (product) orderProduct(product);
      });
    });
}

// تجهيز رسالة الطلب
async function orderProduct(product) {
  const message =
    `مرحباً، أريد طلب هذا المنتج:\n` +
    `المنتج: ${product.name}\n` +
    `السعر: ${formatPrice(product.price)}`;

  try {
    await navigator.clipboard.writeText(message);
    alert("تم نسخ رسالة الطلب! افتح صفحة المتجر والصق الرسالة لإرسالها.");
  } catch (error) {
    alert("اسم المنتج: " + product.name +
      "\nالسعر: " + formatPrice(product.price));
  }

  window.open(FACEBOOK_PAGE_URL, "_blank");
}

// البحث
searchInput.addEventListener("input", renderProducts);

// تشغيل الموقع
loadProducts();
