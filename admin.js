
const loginSection = document.getElementById("loginSection");
const dashboardSection = document.getElementById("dashboardSection");

const loginForm = document.getElementById("loginForm");
const productForm = document.getElementById("productForm");

const loginMessage = document.getElementById("loginMessage");
const formMessage = document.getElementById("formMessage");

const adminProducts = document.getElementById("adminProducts");
const totalProducts = document.getElementById("totalProducts");

const productImage = document.getElementById("productImage");
const imagePreview = document.getElementById("imagePreview");

let products = [];
let editingProductId = null;
let currentImageUrl = "";

// حماية النصوص
function safeText(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

// تنسيق السعر
function priceText(price) {
  return new Intl.NumberFormat("fr-DZ").format(price) + " DA";
}

// إظهار الرسائل
function showMessage(element, message, success = false) {
  element.textContent = message;
  element.style.color = success ? "#16834a" : "#d94b35";
}

// فحص تسجيل الدخول
async function checkSession() {
  const { data, error } = await supabaseClient.auth.getSession();

  if (error) {
    showMessage(loginMessage, error.message);
    return;
  }

  if (data.session) {
    showDashboard();
  } else {
    showLogin();
  }
}

function showLogin() {
  loginSection.hidden = false;
  dashboardSection.hidden = true;
}

async function showDashboard() {
  loginSection.hidden = true;
  dashboardSection.hidden = false;
  await loadAdminProducts();
}

// تسجيل الدخول
loginForm.addEventListener("submit", async event => {
  event.preventDefault();

  const email = document.getElementById("email").value.trim();
  const password = document.getElementById("password").value;

  showMessage(loginMessage, "جاري تسجيل الدخول...");

  const { error } = await supabaseClient.auth.signInWithPassword({
    email,
    password
  });

  if (error) {
    showMessage(loginMessage, "تعذر تسجيل الدخول. تحقق من البريد وكلمة المرور.");
    console.error(error);
    return;
  }

  loginForm.reset();
  await showDashboard();
});

// تسجيل الخروج
document.getElementById("logoutButton").addEventListener("click", async () => {
  await supabaseClient.auth.signOut();
  showLogin();
});

// تحميل المنتجات
async function loadAdminProducts() {
  adminProducts.innerHTML = "<p>جاري تحميل المنتجات...</p>";

  const { data, error } = await supabaseClient
    .from("products")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    console.error(error);
    adminProducts.innerHTML = "<p>تعذر تحميل المنتجات.</p>";
    return;
  }

  products = data || [];
  totalProducts.textContent = products.length;

  renderAdminProducts();
}

// عرض المنتجات داخل لوحة التحكم
function renderAdminProducts() {
  if (products.length === 0) {
    adminProducts.innerHTML = "<p>لم تضف أي منتج بعد.</p>";
    return;
  }

  adminProducts.innerHTML = products.map(product => `
    <article class="admin-product">
      <img
        src="${safeText(product.image_url || "")}"
        alt="${safeText(product.name)}"
        onerror="this.style.display='none'"
      >

      <div class="admin-product-info">
        <h3>${safeText(product.name)}</h3>

        <p>${priceText(product.price)}</p>

        <p>${product.is_available ? "متوفر" : "غير متوفر"}</p>

        <div class="admin-product-actions">
          <button data-action="edit" data-id="${safeText(product.id)}">
            تعديل
          </button>

          <button data-action="toggle" data-id="${safeText(product.id)}">
            ${product.is_available ? "إخفاء" : "إظهار"}
          </button>

          <button data-action="delete" data-id="${safeText(product.id)}">
            حذف
          </button>
        </div>
      </div>
    </article>
  `).join("");
}

// التعامل مع أزرار المنتجات
adminProducts.addEventListener("click", async event => {
  const button = event.target.closest("button[data-action]");

  if (!button) return;

  const product = products.find(item => item.id === button.dataset.id);

  if (!product) return;

  const action = button.dataset.action;

  if (action === "edit") {
    startEditing(product);
  }

  if (action === "toggle") {
    await toggleAvailability(product);
  }

  if (action === "delete") {
    await deleteProduct(product);
  }
});

// معاينة الصورة
productImage.addEventListener("change", () => {
  const file = productImage.files[0];

  if (!file) return;

  if (!file.type.startsWith("image/")) {
    showMessage(formMessage, "اختر ملف صورة صالحاً.");
    productImage.value = "";
    return;
  }

  const previewUrl = URL.createObjectURL(file);

  imagePreview.src = previewUrl;
  imagePreview.hidden = false;
});

// رفع الصورة إلى Supabase Storage
async function uploadImage(file) {
  const extension = file.name.split(".").pop().toLowerCase();
  const fileName =
    crypto.randomUUID() + "." + extension;

  const filePath = fileName;

  const { error } = await supabaseClient.storage
    .from("product-images")
    .upload(filePath, file, {
      cacheControl: "3600",
      upsert: false
    });

  if (error) {
    throw error;
  }

  const { data } = supabaseClient.storage
    .from("product-images")
    .getPublicUrl(filePath);

  return data.publicUrl;
}

// إضافة أو تعديل منتج
productForm.addEventListener("submit", async event => {
  event.preventDefault();

  const saveButton = document.getElementById("saveButton");
  const file = productImage.files[0];

  const name = document.getElementById("productName").value.trim();
  const price = Number(document.getElementById("productPrice").value);
  const category = document.getElementById("productCategory").value.trim();
  const description = document.getElementById("productDescription").value.trim();
  const isAvailable = document.getElementById("productAvailable").checked;

  if (!name || !Number.isFinite(price) || price < 0) {
    showMessage(formMessage, "تحقق من اسم المنتج والسعر.");
    return;
  }

  saveButton.disabled = true;
  saveButton.textContent = "جاري الحفظ...";

  try {
    let imageUrl = currentImageUrl;

    if (file) {
      imageUrl = await uploadImage(file);
    }

    const productData = {
      name,
      price,
      category: category || null,
      description: description || null,
      image_url: imageUrl || null,
      is_available: isAvailable
    };

    let result;

    if (editingProductId) {
      result = await supabaseClient
        .from("products")
        .update(productData)
        .eq("id", editingProductId);
    } else {
      result = await supabaseClient
        .from("products")
        .insert(productData);
    }

    if (result.error) {
      throw result.error;
    }

    showMessage(formMessage, "تم حفظ المنتج بنجاح!", true);

    resetProductForm();
    await loadAdminProducts();

  } catch (error) {
    console.error(error);
    showMessage(formMessage, "حدث خطأ أثناء الحفظ: " + error.message);
  } finally {
    saveButton.disabled = false;
    saveButton.textContent = "حفظ المنتج";
  }
});

// بدء تعديل منتج
function startEditing(product) {
  editingProductId = product.id;
  currentImageUrl = product.image_url || "";

  document.getElementById("productName").value = product.name || "";
  document.getElementById("productPrice").value = product.price ?? "";
  document.getElementById("productCategory").value = product.category || "";
  document.getElementById("productDescription").value = product.description || "";
  document.getElementById("productAvailable").checked = product.is_available;

  productImage.value = "";

  if (currentImageUrl) {
    imagePreview.src = currentImageUrl;
    imagePreview.hidden = false;
  } else {
    imagePreview.hidden = true;
  }

  document.getElementById("formTitle").textContent = "تعديل المنتج";
  document.getElementById("saveButton").textContent = "حفظ التعديلات";
  document.getElementById("cancelEditButton").hidden = false;

  window.scrollTo({ top: 0, behavior: "smooth" });
}

// إظهار أو إخفاء منتج
async function toggleAvailability(product) {
  const { error } = await supabaseClient
    .from("products")
    .update({ is_available: !product.is_available })
    .eq("id", product.id);

  if (error) {
    alert("تعذر تغيير حالة المنتج.");
    console.error(error);
    return;
  }

  await loadAdminProducts();
}

// حذف منتج
async function deleteProduct(product) {
  const confirmed = confirm(
    `هل أنت متأكد من حذف المنتج "${product.name}"؟`
  );

  if (!confirmed) return;

  const { error } = await supabaseClient
    .from("products")
    .delete()
    .eq("id", product.id);

  if (error) {
    alert("تعذر حذف المنتج.");
    console.error(error);
    return;
  }

  await loadAdminProducts();
}

// إعادة تعيين النموذج
function resetProductForm() {
  productForm.reset();

  editingProductId = null;
  currentImageUrl = "";

  imagePreview.src = "";
  imagePreview.hidden = true;

  document.getElementById("formTitle").textContent = "إضافة منتج جديد";
  document.getElementById("saveButton").textContent = "حفظ المنتج";
  document.getElementById("cancelEditButton").hidden = true;
}

// إلغاء التعديل
document.getElementById("cancelEditButton")
  .addEventListener("click", resetProductForm);

// السنة الحالية
document.getElementById("adminYear").textContent =
  new Date().getFullYear();

// بدء التشغيل
checkSession();

supabaseClient.auth.onAuthStateChange((event, session) => {
  if (event === "SIGNED_OUT") {
    showLogin();
  }
});

const changePasswordBtn = document.getElementById("changePasswordBtn");

if (changePasswordBtn) {
  changePasswordBtn.addEventListener("click", async () => {
    const newPassword = document.getElementById("newPassword").value;
    const confirmPassword = document.getElementById("confirmPassword").value;
    const message = document.getElementById("passwordMessage");

    if (newPassword.length < 8) {
      message.textContent = "كلمة المرور يجب أن تكون 8 أحرف على الأقل";
      return;
    }

    if (newPassword !== confirmPassword) {
      message.textContent = "كلمتا المرور غير متطابقتين";
      return;
    }

    message.textContent = "جاري تغيير كلمة المرور...";

    const { error } = await supabaseClient.auth.updateUser({
      password: newPassword
    });

    if (error) {
      message.textContent = "حدث خطأ: " + error.message;
      return;
    }

    message.textContent = "تم تغيير كلمة المرور بنجاح!";
    document.getElementById("newPassword").value = "";
    document.getElementById("confirmPassword").value = "";
  });
}
