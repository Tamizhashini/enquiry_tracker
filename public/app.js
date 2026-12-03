const enquiryForm = document.querySelector("#enquiry-form");
const formFeedback = document.querySelector("#form-feedback");

document.querySelector("#year").textContent = new Date().getFullYear();

enquiryForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!enquiryForm.reportValidity()) return;

  const submitButton = enquiryForm.querySelector("button[type='submit']");
  submitButton.disabled = true;
  formFeedback.textContent = "Sending your enquiry...";
  formFeedback.className = "form-feedback";

  try {
    const response = await fetch("/api/enquiries", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
      body: new URLSearchParams(new FormData(enquiryForm))
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "We could not send your enquiry.");
    enquiryForm.reset();
    formFeedback.textContent = "Thanks. Your enquiry has been sent to our team.";
    formFeedback.classList.add("success-message");
  } catch (error) {
    formFeedback.textContent = error.message || "Could not reach the server. Please try again.";
    formFeedback.classList.add("error-message");
  } finally {
    submitButton.disabled = false;
  }
});