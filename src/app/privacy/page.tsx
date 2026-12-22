import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy Policy · MemoryHelper",
  description:
    "How MemoryHelper collects, uses, and protects your information, including Google account information.",
};

export default function PrivacyPolicyPage() {
  return (
    <div className="bg-white text-gray-800 leading-relaxed">
      <div className="max-w-3xl mx-auto px-6 py-12">
        <h1 className="text-3xl font-bold mb-6">MemoryHelper Privacy Policy</h1>
        <p className="mb-8 text-sm text-gray-500">Last updated: December 22, 2026</p>

        <p className="mb-4">
          MemoryHelper is an educational learning platform that helps students
          learn Chinese characters and Mandarin (including the MandarinLearner
          Grades 1–6 lessons), Bible reading, English, math, and Spanish,
          using spaced repetition, quizzes, and progress tracking. This policy
          explains what information we collect, how we use it, and the choices
          you have.
        </p>

        <h2 className="text-2xl font-semibold mt-10 mb-4">Information we collect</h2>
        <ul className="list-disc list-inside space-y-2 mb-4">
          <li>
            <span className="font-semibold">Account information:</span> the
            email address and display name you provide when you create an
            account with email and password.
          </li>
          <li>
            <span className="font-semibold">Google account information:</span>{" "}
            if you sign in with Google, we receive your basic profile
            information from Google — your name, email address, and profile
            picture if provided. We never receive your Google password.
          </li>
          <li>
            <span className="font-semibold">Learning records:</span> your
            study material, lessons completed, character mastery, quiz
            results, review schedule, and learning progress.
          </li>
        </ul>

        <h2 className="text-2xl font-semibold mt-10 mb-4">How we use information</h2>
        <p className="mb-4">
          We use this information only to provide the learning service itself:
          authenticating your account, syncing your learning progress across
          devices, scheduling reviews, and showing your learning records. Sign
          in with Google is used only for account authentication and progress
          sync.
        </p>
        <p className="mb-4">
          We do not sell personal information or Google user data. We do not
          use it for advertising, and we do not use it to train artificial
          intelligence or machine learning models.
        </p>
        <p className="mb-4">
          MemoryHelper does not use Google APIs or Google user data to create,
          edit, or distribute AI-generated intimate imagery or any sexual
          content.
        </p>
        <p className="mb-4">
          Our use of information received from Google APIs adheres to the{" "}
          <a
            href="https://developers.google.com/terms/api-services-user-data-policy"
            className="text-blue-600 hover:underline"
          >
            Google API Services User Data Policy
          </a>
          , including the Limited Use requirements.
        </p>

        <h2 className="text-2xl font-semibold mt-10 mb-4">Sharing</h2>
        <p className="mb-4">
          We share information only with the service providers that host and
          operate the service on our behalf (such as hosting and database
          providers), and only as needed to run MemoryHelper. We do not share
          Google user data with third parties for their own purposes.
        </p>

        <h2 className="text-2xl font-semibold mt-10 mb-4">Children</h2>
        <p className="mb-4">
          The learning content is designed for school-age students, but
          accounts should be created and managed by a parent or guardian, with
          children learning under the parent&apos;s account. We do not ask
          children to provide their name, school, or other personal
          information; learning records are associated only with the
          parent&apos;s account.
        </p>

        <h2 className="text-2xl font-semibold mt-10 mb-4">Retention and deletion</h2>
        <p className="mb-4">
          Account information and learning records are kept on our servers
          until you ask us to delete them. To delete your account and all
          associated learning records, email us from your account email
          address at{" "}
          <a
            href="mailto:mandarinlearner56@gmail.com"
            className="text-blue-600 hover:underline"
          >
            mandarinlearner56@gmail.com
          </a>{" "}
          and we will process the request and confirm when it is done.
        </p>

        <h2 className="text-2xl font-semibold mt-10 mb-4">Contact</h2>
        <p className="mb-4">
          Questions about this policy or your data:{" "}
          <a
            href="mailto:mandarinlearner56@gmail.com"
            className="text-blue-600 hover:underline"
          >
            mandarinlearner56@gmail.com
          </a>
        </p>
      </div>
    </div>
  );
}
