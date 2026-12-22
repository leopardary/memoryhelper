import SubjectCard from "@/app/components/SubjectCard";
import PaginationBar from "@/app/components/PaginationBar";
import {getSubjectCount, getSubjectsWithPagination} from "@/lib/db/api/subject";
import {HeroCard} from '@/app/components/HeroCard';

export default async function Home(props: {
  searchParams: Promise<{
    page: string;
  }>
}) {
  const page = (await props.searchParams)?.page || '1';
  const currentPage = parseInt(page);
  const pageSize = 3;
  const heroItemCount = 1;
  const totalItemCount = await getSubjectCount();
  const totalPages = Math.ceil((totalItemCount - heroItemCount) / pageSize);

  const subjects = await getSubjectsWithPagination(currentPage, pageSize, heroItemCount);
  return (
    <div className="flex flex-col items-center">
      {currentPage === 1 && subjects.length > 0 && (<HeroCard imageSrcs={subjects[0].imageUrls} imageAlt={subjects[0].title} title={subjects[0].title} description={subjects[0].description} href={"/subject/" + subjects[0].id} buttonContent={"Check it out"} />)}

      <div className="w-full my-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {(currentPage === 1 ? subjects.slice(1) : subjects).map((subject) => (
          <SubjectCard subject={subject} key={subject.id} />
        ))}
      </div>
      {totalPages > 1 && (
        <PaginationBar currentPage={currentPage} totalPages={totalPages} />
      )}

      <section className="w-full max-w-3xl mt-10 border-t border-gray-200 pt-6 pb-4 text-gray-700 leading-relaxed">
        <h2 className="text-xl font-semibold mb-3">About MemoryHelper</h2>
        <p className="mb-3">
          MemoryHelper is an educational learning platform that helps students
          learn Chinese characters and Mandarin (Grades 1–6 lessons), Bible
          reading, English, math, and Spanish, using spaced repetition,
          quizzes, and progress tracking. Sign in with Google is used only to
          authenticate your account and sync your learning progress across
          devices; we access only your basic profile information (name, email
          address, and profile picture if provided). MemoryHelper does not use
          Google APIs or Google user data to create, edit, or distribute
          AI-generated intimate imagery or any sexual content, and does not
          sell Google user data or use it for advertising or AI model
          training.
        </p>
        <p>
          <a href="/privacy" className="text-blue-600 hover:underline">
            Privacy Policy
          </a>
        </p>
      </section>
    </div>
  );
}
